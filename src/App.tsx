import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiRequest, createEquipment, getApiErrorMessage } from './api';
import loginVisual from './assets/login-visual.svg';
import './App.css';

interface City {
  CityId: number;
  CityName: string;
}

interface Street {
  Id: number;
  Name: string;
}

interface Site {
  Id: number;
  Type: string;
  Active: boolean;
  HouseNumber: string | null;
  LastUpdate: string;
}

interface DetailEntry {
  label: string;
  value: string;
}

interface DetailSection {
  title: string;
  entries: DetailEntry[];
}

interface EquipmentConfigForm {
  host: string;
  ip: string;
  mac: string;
}

interface FeedbackModalState {
  isOpen: boolean;
  tone: 'success' | 'error';
  title: string;
  message: string;
}

interface AvailabilityModalState {
  isOpen: boolean;
}

interface DeleteConfirmModalState {
  isOpen: boolean;
  message: string;
}

interface FindEquipmentModalState {
  isOpen: boolean;
  host: string;
  error: string;
  isLoading: boolean;
}

interface FindLinecodeModalState {
  isOpen: boolean;
  linecode: string;
  error: string;
  isLoading: boolean;
}

interface AssignableSiteRow {
  Id: number;
  Type: string;
  City: string;
  Street: string;
  BuildingNumber: string;
}

interface EquipmentTypeOption {
  id: string;
  label: string;
}

interface ConnectOptionState {
  id: string;
  host: string;
  seqNum: string;
}

interface PortMapTerminalLine {
  port: string;
  lineCode: string;
}

interface PortMapTrace {
  sourceEquipment: string;
  sourcePort: string;
  sourceLineCode: string;
  middleEquipment: string;
  middlePort: string;
  middleLineCode: string;
  destinationEquipment: string;
  destinationPort: string;
  terminalLines: PortMapTerminalLine[];
}

type SiteActivityState = 'active' | 'not-active' | 'unknown';
type AppView = 'dashboard' | 'site-detail' | 'equipment-host-detail' | 'create-site' | 'full-stats' | 'port-map';

interface SessionUser {
  email: string;
  name: string;
}

interface ApiResponse<T> {
  Code?: number;
  Message?: string;
  Data?: T;
  code?: number;
  message?: string;
  data?: T;
}

type RawCity = Partial<City> & {
  CityId?: number | string;
  cityId?: number | string;
  Id?: number | string;
  id?: number | string;
  CityName?: string;
  cityName?: string;
  Name?: string;
  name?: string;
};

type RawStreet = Partial<Street> & {
  Id?: number | string;
  id?: number | string;
  Name?: string;
  name?: string;
};

type RawSite = Partial<Site> & {
  Id?: number | string;
  id?: number | string;
  Type?: string;
  type?: string;
  Active?: boolean;
  active?: boolean;
  HouseNumber?: number | string | null;
  houseNumber?: number | string | null;
  LastUpdate?: string;
  lastUpdate?: string;
};

const sidebarButtons = ['CREATE SITE', 'FIND EQUIPMENT', 'FIND LINECODE', 'PORT MAP'];
const createSiteTypeOptions = [
  { value: '1', label: 'building' },
  { value: '2', label: 'aggregation' },
  { value: '3', label: 'gov' },
];
const equipmentTypeNames: Record<string, string> = {
  '1': 'OLT6200',
  '2': 'OLT6320',
  '3': 'splitter2',
  '4': 'splitter4',
  '5': 'splitter8',
  '6': 'splitter16',
  '7': 'CTS12',
  '8': 'CTS24',
};
const equipmentTypeIdsByName = Object.fromEntries(
  Object.entries(equipmentTypeNames).map(([id, label]) => [normalizeKeyName(label), Number(id)]),
) as Record<string, number>;
const statsTrendData = [168, 176, 189, 205, 214, 228, 241, 253, 261, 274, 289, 301];
const statsTrendLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const statsMixData = [
  { label: 'GPON OLT', value: 42 },
  { label: 'Aggregation', value: 28 },
  { label: 'Splitters', value: 18 },
  { label: 'CTS Nodes', value: 12 },
];
const statsActivityFeed = [
  { title: 'Provisioned buildings', value: '+19 this week' },
  { title: 'Recovered alerts', value: '31 ports stabilized' },
  { title: 'Pending activations', value: '14 sites in queue' },
  { title: 'Field interventions', value: '6 technician visits' },
];
const statsBiggestSites = [
  { label: 'London', connected: true, note: 'Main backbone stable' },
  { label: 'Frankfrut', connected: true, note: 'International uplink stable' },
  { label: 'Tel Aviv', connected: true, note: 'Main router online' },
];
const telAvivTrafficData = [58, 64, 61, 76, 82, 88, 91, 86, 79, 84, 96, 102];
const telAvivTrafficLabels = ['00', '02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22'];
const staticPortMapTrace: PortMapTrace = {
  sourceEquipment: 'OLT.1008.2',
  sourcePort: '3',
  sourceLineCode: '300003',
  middleEquipment: 'CTS.1002.5',
  middlePort: '2',
  middleLineCode: '300004',
  destinationEquipment: 'SP.1003.5',
  destinationPort: '2',
  terminalLines: [
    { port: '1', lineCode: '100000' },
    { port: '8', lineCode: '100025' },
    { port: '10', lineCode: '100088' },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function buildStatsTrendPoints(values: number[]) {
  if (!values.length) {
    return '';
  }

  const maxValue = Math.max(...values);
  const minValue = Math.min(...values);
  const valueRange = maxValue - minValue || 1;

  return values
    .map((value, index) => {
      const x = (index / Math.max(values.length - 1, 1)) * 100;
      const y = 88 - ((value - minValue) / valueRange) * 64;
      return `${x},${y}`;
    })
    .join(' ');
}

function buildNextTrafficData(previous: number[]) {
  return previous.map((value, index, values) => {
    if (index < values.length - 1) {
      return values[index + 1];
    }

    const nextValue = value + Math.round((Math.random() - 0.5) * 18);
    return Math.max(48, Math.min(118, nextValue));
  });
}

function prettifyKey(key: string) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function normalizeKeyName(key: string) {
  return key.replace(/[\s_-]+/g, '').toLowerCase();
}

function normalizePortMapValue(value: string) {
  return value.trim().toUpperCase();
}

function getStaticPortMapTrace(host: string, port: string) {
  if (normalizePortMapValue(host) === staticPortMapTrace.sourceEquipment && port.trim() === staticPortMapTrace.sourcePort) {
    return staticPortMapTrace;
  }

  return null;
}

function isZipSeqKey(key: string) {
  return normalizeKeyName(key) === 'zipseq';
}

function isStreetIdKey(key: string) {
  return normalizeKeyName(key) === 'streetid';
}

function isSiteIdKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'siteid'
    || normalizedKey === 'siteit'
    || (/site+i?d?/.test(normalizedKey) && normalizedKey.includes('site') && (normalizedKey.includes('id') || normalizedKey.endsWith('it')));
}

function isStreetNameKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'streetname' || normalizedKey === 'street';
}

function isHouseNumberKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'house'
    || normalizedKey === 'housenumber'
    || normalizedKey === 'housenum'
    || normalizedKey === 'houseno'
    || normalizedKey === 'building'
    || normalizedKey === 'buildingnum'
    || normalizedKey === 'buildingno'
    || normalizedKey === 'buildingnumber'
    || normalizedKey === 'number'
    || (normalizedKey.includes('house') && (normalizedKey.includes('num') || normalizedKey.includes('number') || normalizedKey.includes('no')))
    || (normalizedKey.includes('building') && (normalizedKey.includes('num') || normalizedKey.includes('number') || normalizedKey.includes('no')));
}

function isCityNameKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'city' || normalizedKey === 'cityname';
}

function isSiteTypeKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'type' || normalizedKey === 'sitetype';
}

function isCommentsKey(key: string) {
  const normalizedKey = normalizeKeyName(key);
  return normalizedKey === 'comments' || normalizedKey === 'comment';
}

function getSiteActivityState(value: unknown): SiteActivityState {
  if (value === 1 || value === '1' || value === true || value === 'true') {
    return 'active';
  }

  if (value === 0 || value === '0' || value === false || value === 'false') {
    return 'not-active';
  }

  return 'unknown';
}

function formatSiteActivity(value: unknown) {
  const state = getSiteActivityState(value);

  switch (state) {
    case 'active':
      return 'Active';
    case 'not-active':
      return 'Not Active';
    default:
      return 'Unknown';
  }
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }

  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => formatDetailValue(item)).join(', ');
  }

  return JSON.stringify(value);
}

function formatDetailFieldValue(key: string, value: unknown) {
  const normalizedKey = normalizeKeyName(key);

  if (normalizedKey === 'active' || normalizedKey === 'isactive') {
    return formatSiteActivity(value);
  }

  if (normalizedKey === 'type') {
    const typeValue = formatDetailValue(value);
    return equipmentTypeNames[typeValue] ?? typeValue;
  }

  return formatDetailValue(value);
}

function isValidIpv4Address(value: string) {
  const octets = value.split('.');

  if (octets.length !== 4) {
    return false;
  }

  return octets.every(octet => /^[0-9]{1,3}$/.test(octet) && Number(octet) >= 0 && Number(octet) <= 255);
}

function isValidMacAddress(value: string) {
  return /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(value);
}

function normalizeMacAddress(value: string) {
  return value.toUpperCase();
}

function getApiData<T>(payload: ApiResponse<T> | unknown) {
  if (isRecord(payload)) {
    return payload.Data ?? payload.data ?? payload;
  }

  return payload;
}

function getStatusCode(payload: unknown) {
  if (!isRecord(payload)) {
    return null;
  }

  const code = payload.Code ?? payload.code;
  return typeof code === 'number' ? code : null;
}

function formatDateOnly(value: string) {
  if (!value) {
    return '-';
  }

  const datePart = value.split('T')[0];
  return datePart || value;
}

function formatSiteType(value: string) {
  switch (value) {
    case '1':
      return 'BUILDING';
    case '2':
      return 'AGGREGATION';
    case '3':
      return 'GOV';
    default:
      return value || '-';
  }
}

function formatAssignmentCell(column: string, value: string) {
  const col = normalizeKeyName(column);

  if (col === 'type' || col === 'sitetype') {
    switch (value) {
      case '1': return 'BUILDING';
      case '2': return 'AGGREGATION';
      case '3': return 'GOV';
      default: return value || '-';
    }
  }

  if (col === 'active' || col === 'isactive' || col === 'status') {
    if (value === '0' || value === 'false' || value === 'Not Active') return 'NOT ACTIVE';
    if (value === '1' || value === 'true' || value === 'Active') return 'ACTIVE';
  }

  return value || '-';
}

function getSiteDetailHeading(site: Site | null) {
  const siteType = formatSiteType(site?.Type ?? '');
  return `${siteType} Site #${site?.Id ?? '-'}`;
}

function getResponseMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return '';
  }

  const message = (payload as { Message?: unknown; message?: unknown }).Message
    ?? (payload as { Message?: unknown; message?: unknown }).message;

  return typeof message === 'string' ? message : '';
}

function getResponseReason(payload: unknown): string {
  const extractReason = (value: unknown, depth = 0): string => {
    if (depth > 4 || value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'string') {
      const trimmedValue = value.trim();

      if (!trimmedValue) {
        return '';
      }

      try {
        return extractReason(JSON.parse(trimmedValue), depth + 1);
      } catch {
        const reasonMatch = trimmedValue.match(/["']reason["']\s*:\s*["']([^"']+)["']/i);
        return reasonMatch?.[1]?.trim() ?? '';
      }
    }

    if (typeof value !== 'object') {
      return '';
    }

    const directReason = (value as { Reason?: unknown; reason?: unknown }).Reason
      ?? (value as { Reason?: unknown; reason?: unknown }).reason;

    if (typeof directReason === 'string' && directReason.trim()) {
      return directReason.trim();
    }

    const candidateFields = [
      (value as { Message?: unknown }).Message,
      (value as { message?: unknown }).message,
      (value as { Error?: unknown }).Error,
      (value as { error?: unknown }).error,
      (value as { Data?: unknown }).Data,
      (value as { data?: unknown }).data,
    ];

    for (const field of candidateFields) {
      const nestedReason = extractReason(field, depth + 1);
      if (nestedReason) {
        return nestedReason;
      }
    }

    for (const nestedValue of Object.values(value)) {
      const nestedReason = extractReason(nestedValue, depth + 1);
      if (nestedReason) {
        return nestedReason;
      }
    }

    return '';
  };

  return extractReason(payload);
}

function extractSixDigitNumber(payload: unknown): string {
  const inspect = (value: unknown, depth = 0): string => {
    if (depth > 5 || value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'number' || typeof value === 'bigint') {
      const text = String(value);
      return /^\d{6}$/.test(text) ? text : '';
    }

    if (typeof value === 'string') {
      const trimmedValue = value.trim();

      if (!trimmedValue) {
        return '';
      }

      if (/^\d{6}$/.test(trimmedValue)) {
        return trimmedValue;
      }

      const match = trimmedValue.match(/\b\d{6}\b/);
      if (match) {
        return match[0];
      }

      try {
        return inspect(JSON.parse(trimmedValue), depth + 1);
      } catch {
        return '';
      }
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        const result = inspect(item, depth + 1);
        if (result) {
          return result;
        }
      }

      return '';
    }

    if (typeof value === 'object') {
      for (const nestedValue of Object.values(value)) {
        const result = inspect(nestedValue, depth + 1);
        if (result) {
          return result;
        }
      }

      try {
        const serialized = JSON.stringify(value);
        const serializedMatch = serialized.match(/\b\d{6}\b/);

        if (serializedMatch) {
          return serializedMatch[0];
        }
      } catch {
        // Ignore serialization failures and keep falling through.
      }

      return '';
    }

    return '';
  };

  return inspect(payload);
}

function isRequestSuccess(status: number, payload: unknown) {
  if (payload && typeof payload === 'object') {
    const code = (payload as { Code?: unknown; code?: unknown }).Code
      ?? (payload as { Code?: unknown; code?: unknown }).code;
    const success = (payload as { Success?: unknown; success?: unknown }).Success
      ?? (payload as { Success?: unknown; success?: unknown }).success;

    if (typeof success === 'boolean') {
      return success;
    }

    if (typeof code === 'number') {
      return code === 0 || code === 200;
    }
  }

  return status >= 200 && status < 300;
}

function getPrimaryDetailRecord(payload: unknown) {
  const data = getApiData(payload);

  if (!isRecord(data)) {
    return null;
  }

  const preferredKeys = ['siteFullInfo', 'siteInfo', 'site', 'parentSiteInfo', 'parentSite', 'info'];

  for (const key of preferredKeys) {
    const candidate = data[key];

    if (isRecord(candidate)) {
      return candidate;
    }
  }

  return data;
}

function getSiteComments(payload: unknown) {
  const primaryRecord = getPrimaryDetailRecord(payload);

  if (!primaryRecord) {
    return '';
  }

  const entry = Object.entries(primaryRecord).find(([key, value]) => isCommentsKey(key) && typeof value === 'string' && value.trim());
  return entry && typeof entry[1] === 'string' ? entry[1] : '';
}

function getAssignedToSiteId(payload: unknown, currentSiteId?: number) {
  const primaryRecord = getPrimaryDetailRecord(payload);

  if (!primaryRecord) {
    return null;
  }

  const assignToEntry = Object.entries(primaryRecord).find(([key]) => {
    const normalizedKey = normalizeKeyName(key);
    return normalizedKey === 'assignto'
      || normalizedKey === 'assignedto'
      || normalizedKey === 'assignedsiteid';
  });

  if (!assignToEntry) {
    return null;
  }

  const candidateId = Number.parseInt(String(assignToEntry[1]).replace(/[^0-9-]+/g, ''), 10);

  if (!Number.isInteger(candidateId) || candidateId === currentSiteId) {
    return null;
  }

  return candidateId;
}

function getPrimarySiteActivityState(payload: unknown, fallbackActive: boolean | undefined): SiteActivityState {
  const primaryRecord = getPrimaryDetailRecord(payload);

  if (primaryRecord) {
    const activeEntry = Object.entries(primaryRecord).find(([key]) => normalizeKeyName(key) === 'active' || normalizeKeyName(key) === 'isactive');

    if (activeEntry) {
      return getSiteActivityState(activeEntry[1]);
    }
  }

  return typeof fallbackActive === 'boolean' ? getSiteActivityState(fallbackActive) : 'unknown';
}

function getPrimitiveEntries(record: Record<string, unknown>, fallbackStreetName?: string) {
  const hasStreetName = Object.keys(record).some(isStreetNameKey);
  const resolvedStreetName = hasStreetName
    ? formatDetailFieldValue(
      Object.keys(record).find(isStreetNameKey) ?? 'streetName',
      record[Object.keys(record).find(isStreetNameKey) ?? 'streetName'],
    )
    : fallbackStreetName;

  const entries = Object.entries(record)
    .filter(([key, value]) => {
      if (Array.isArray(value) || isRecord(value)) {
        return false;
      }

      if (isZipSeqKey(key) || isCommentsKey(key)) {
        return false;
      }

      if (resolvedStreetName && isStreetIdKey(key)) {
        return false;
      }

      if (normalizeKeyName(key) === 'type') {
        return false;
      }

      return true;
    })
    .map(([key, value]) => ({
      label: prettifyKey(key),
      value: formatDetailFieldValue(key, value),
    }));

  if (resolvedStreetName && resolvedStreetName !== '-') {
    const houseNumberEntry = entries.find(entry => isHouseNumberKey(entry.label));
    const filteredEntries = entries.filter(entry => {
      const normalizedLabel = normalizeKeyName(entry.label);
      return normalizedLabel !== 'street' && normalizedLabel !== 'streetname' && !isHouseNumberKey(entry.label);
    });

    return [
      { label: 'Street Name', value: resolvedStreetName },
      ...(houseNumberEntry ? [houseNumberEntry] : []),
      ...filteredEntries,
    ];
  }

  return entries;
}

function buildDetailSections(payload: unknown, fallbackStreetName?: string): DetailSection[] {
  const data = getApiData(payload);
  const primaryRecord = getPrimaryDetailRecord(payload);

  if (!isRecord(data) || !primaryRecord) {
    return [];
  }

  const sections: DetailSection[] = [];
  const addedTitles = new Set<string>();

  const addSection = (title: string, record: Record<string, unknown>, sectionStreetName?: string) => {
    const entries = getPrimitiveEntries(record, sectionStreetName);

    if (!entries.length || addedTitles.has(title)) {
      return;
    }

    addedTitles.add(title);
    sections.push({ title, entries });
  };

  addSection('Site Info', primaryRecord, fallbackStreetName);

  const collectNestedSections = (source: Record<string, unknown>) => {
    Object.entries(source).forEach(([key, value]) => {
      if (!isRecord(value) || value === primaryRecord) {
        return;
      }

      addSection(prettifyKey(key), value);
    });
  };

  collectNestedSections(data);

  if (primaryRecord !== data) {
    collectNestedSections(primaryRecord);
  }

  return sections;
}

function normalizeEquipmentRows(payload: unknown) {
  const data = getApiData(payload);

  if (!isRecord(data)) {
    return [] as Record<string, string>[];
  }

  const arrayCandidates: Array<{ key: string; value: unknown[] }> = [];

  const collectArrays = (source: Record<string, unknown>) => {
    Object.entries(source).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        arrayCandidates.push({ key, value });
      }
    });
  };

  collectArrays(data);

  Object.values(data).forEach(value => {
    if (isRecord(value)) {
      collectArrays(value);
    }
  });

  const preferredArray = arrayCandidates.find(({ key, value }) => /equipment|equipments|device|devices|item|items/i.test(key)
    && value.some(item => isRecord(item)))
    ?? arrayCandidates.find(({ value }) => value.some(item => isRecord(item)));

  if (!preferredArray) {
    return [] as Record<string, string>[];
  }

  return preferredArray.value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map(item => normalizeEquipmentRecord(item));
}

function normalizeEquipmentRecord(item: Record<string, unknown>) {
  const hasStreetName = Object.keys(item).some(isStreetNameKey);
  const resolvedStreetName = hasStreetName
    ? formatDetailFieldValue(
      Object.keys(item).find(isStreetNameKey) ?? 'streetName',
      item[Object.keys(item).find(isStreetNameKey) ?? 'streetName'],
    )
    : '';

  return Object.fromEntries(
    Object.entries(item)
      .filter(([key]) => !isZipSeqKey(key) && !isSiteIdKey(key) && !(resolvedStreetName && isStreetIdKey(key)))
      .map(([key, value]) => [prettifyKey(key), formatDetailFieldValue(key, value)]),
  );
}

function normalizeFoundEquipmentRow(payload: unknown) {
  const data = getApiData(payload);
  const recordCandidates: Record<string, unknown>[] = [];

  const collectRecords = (source: unknown, depth = 0) => {
    if (depth > 5 || source === null || source === undefined) {
      return;
    }

    if (Array.isArray(source)) {
      source.forEach(item => collectRecords(item, depth + 1));
      return;
    }

    if (!isRecord(source)) {
      return;
    }

    recordCandidates.push(source);
    Object.values(source).forEach(value => {
      if (isRecord(value) || Array.isArray(value)) {
        collectRecords(value, depth + 1);
      }
    });
  };

  collectRecords(data);

  const preferredRecord = recordCandidates.find(record => {
    const normalizedKeys = Object.keys(record).map(normalizeKeyName);
    const hasHost = normalizedKeys.some(key => isHostColumn(key));
    const hasEquipmentId = normalizedKeys.some(key => key === 'id' || key === 'equipmentid' || key === 'deviceid');
    return hasHost && hasEquipmentId;
  }) ?? recordCandidates.find(record => Object.keys(record).map(normalizeKeyName).some(key => isHostColumn(key)));

  return preferredRecord ? normalizeEquipmentRecord(preferredRecord) : null;
}

function normalizeSiteRecord(site: RawSite) {
  const siteId = site.Id ?? site.id;
  const type = site.Type ?? site.type;
  const active = site.Active ?? site.active;
  const houseNumber = site.HouseNumber ?? site.houseNumber;
  const lastUpdate = site.LastUpdate ?? site.lastUpdate;

  if (siteId === undefined || type === undefined || active === undefined || lastUpdate === undefined) {
    return null;
  }

  return {
    Id: Number(siteId),
    Type: String(type),
    Active: Boolean(active),
    HouseNumber: houseNumber === undefined || houseNumber === null ? null : String(houseNumber),
    LastUpdate: String(lastUpdate),
  } satisfies Site;
}

function normalizeRawSites(rawSites: RawSite[]) {
  return rawSites
    .map(site => normalizeSiteRecord(site))
    .filter((site): site is Site => site !== null && !Number.isNaN(site.Id));
}

function normalizeFoundSite(payload: unknown) {
  const data = getApiData(payload);

  const coerceFoundSiteRecord = (site: Record<string, unknown>) => {
    const entries = Object.entries(site);
    const siteIdEntry = entries.find(([key]) => isSiteIdKey(key) || normalizeKeyName(key) === 'id');

    if (!siteIdEntry) {
      return null;
    }

    const siteId = Number.parseInt(String(siteIdEntry[1]).replace(/[^0-9-]+/g, ''), 10);

    if (!Number.isInteger(siteId)) {
      return null;
    }

    const typeEntry = entries.find(([key]) => isSiteTypeKey(key));
    const activeEntry = entries.find(([key]) => {
      const normalizedKey = normalizeKeyName(key);
      return normalizedKey === 'active' || normalizedKey === 'isactive' || normalizedKey === 'status';
    });
    const houseNumberEntry = entries.find(([key]) => isHouseNumberKey(key));
    const lastUpdateEntry = entries.find(([key]) => normalizeKeyName(key) === 'lastupdate');

    return {
      Id: siteId,
      Type: typeEntry ? formatDetailValue(typeEntry[1]) : '1',
      Active: activeEntry ? getSiteActivityState(activeEntry[1]) === 'active' : false,
      HouseNumber: houseNumberEntry ? formatDetailValue(houseNumberEntry[1]) : null,
      LastUpdate: lastUpdateEntry ? formatDetailValue(lastUpdateEntry[1]) : '',
    } satisfies Site;
  };

  const collectRecords = (source: unknown, result: Record<string, unknown>[] = [], depth = 0) => {
    if (depth > 5 || source === null || source === undefined) {
      return result;
    }

    if (Array.isArray(source)) {
      source.forEach(item => collectRecords(item, result, depth + 1));
      return result;
    }

    if (!isRecord(source)) {
      return result;
    }

    result.push(source);
    Object.values(source).forEach(value => {
      if (isRecord(value) || Array.isArray(value)) {
        collectRecords(value, result, depth + 1);
      }
    });

    return result;
  };

  if (Array.isArray(data)) {
    return normalizeRawSites(data as RawSite[])[0] ?? null;
  }

  if (!isRecord(data)) {
    return null;
  }

  const siteCandidates = [
    data,
    data.site,
    data.siteInfo,
    data.siteFullInfo,
    data.data,
  ];

  for (const candidate of siteCandidates) {
    if (isRecord(candidate)) {
      const normalizedSite = normalizeRawSites([candidate as RawSite])[0];

      if (normalizedSite) {
        return normalizedSite;
      }

      const fallbackSite = coerceFoundSiteRecord(candidate);

      if (fallbackSite) {
        return fallbackSite;
      }
    }

    if (Array.isArray(candidate)) {
      const normalizedSite = normalizeRawSites(candidate as RawSite[])[0];

      if (normalizedSite) {
        return normalizedSite;
      }

      for (const item of candidate) {
        if (isRecord(item)) {
          const fallbackSite = coerceFoundSiteRecord(item);

          if (fallbackSite) {
            return fallbackSite;
          }
        }
      }
    }
  }

  const fallbackRecord = collectRecords(data).find(record => coerceFoundSiteRecord(record));

  if (fallbackRecord) {
    return coerceFoundSiteRecord(fallbackRecord);
  }

  return null;
}

function normalizeAssignedSiteRows(payload: unknown, siteId?: number) {
  const data = getApiData(payload);

  if (!isRecord(data) && !Array.isArray(data)) {
    return [] as Record<string, string>[];
  }

  const arrayCandidates: Array<{ key: string; value: unknown[] }> = [];

  if (Array.isArray(data) && data.some(item => isRecord(item))) {
    arrayCandidates.push({ key: 'sites', value: data });
  }

  const collectAssignmentArrays = (source: unknown) => {
    if (!isRecord(source)) {
      return;
    }

    Object.entries(source).forEach(([key, value]) => {
      if (Array.isArray(value) && value.some(item => isRecord(item))) {
        if (/assign|assignment|assigned|sites?/i.test(key)) {
          arrayCandidates.push({ key, value });
          return;
        }

        const hasAssignmentFields = value.some(item => isRecord(item)
          && Object.keys(item).some(column => /assign|assignment|assigned|sites?/i.test(column) || isSiteIdKey(column)));

        if (hasAssignmentFields) {
          arrayCandidates.push({ key, value });
          return;
        }
      }

      if (isRecord(value)) {
        collectAssignmentArrays(value);
      }
    });
  };

  if (isRecord(data)) {
    collectAssignmentArrays(data);
  }

  if (!arrayCandidates.length) {
    return [] as Record<string, string>[];
  }

  const rawRows = arrayCandidates
    .flatMap(candidate => candidate.value)
    .filter((item): item is Record<string, unknown> => isRecord(item));

  const filteredRows = rawRows.filter(row => {
    if (!siteId) {
      return true;
    }

    const siteIdText = String(siteId);
    const entries = Object.entries(row);
    const hasSiteIdColumns = entries.some(([key]) => isSiteIdKey(key));

    if (!hasSiteIdColumns) {
      return true;
    }

    return entries.some(([key, value]) => isSiteIdKey(key) && formatDetailFieldValue(key, value) === siteIdText);
  });

  return filteredRows.map(row => Object.fromEntries(
    Object.entries(row)
      .filter(([, value]) => !Array.isArray(value) && !isRecord(value))
      .map(([key, value]) => [prettifyKey(key), formatDetailFieldValue(key, value)]),
  ));
}

function normalizeAssignableSiteRows(payload: unknown, currentSiteId?: number) {
  const data = getApiData(payload);

  if (!isRecord(data) && !Array.isArray(data)) {
    return [] as AssignableSiteRow[];
  }

  const arrayCandidates: unknown[][] = [];

  const collectArrays = (source: unknown) => {
    if (!isRecord(source)) {
      return;
    }

    Object.values(source).forEach(value => {
      if (Array.isArray(value) && value.some(item => isRecord(item))) {
        arrayCandidates.push(value);
        return;
      }

      if (isRecord(value)) {
        collectArrays(value);
      }
    });
  };

  if (Array.isArray(data) && data.some(item => isRecord(item))) {
    arrayCandidates.push(data);
  }

  if (isRecord(data)) {
    collectArrays(data);
  }

  const rowsById = new Map<number, AssignableSiteRow>();

  arrayCandidates
    .flatMap(candidate => candidate)
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .forEach(row => {
      const entries = Object.entries(row);
      const idEntry = entries.find(([key]) => isSiteIdKey(key) || normalizeKeyName(key) === 'id');

      if (!idEntry) {
        return;
      }

      const siteId = Number(formatDetailValue(idEntry[1]));

      if (Number.isNaN(siteId) || siteId === currentSiteId || rowsById.has(siteId)) {
        return;
      }

      const typeEntry = entries.find(([key]) => isSiteTypeKey(key));
      const cityEntry = entries.find(([key]) => isCityNameKey(key));
      const streetEntry = entries.find(([key]) => isStreetNameKey(key));
      const buildingEntry = entries.find(([key]) => isHouseNumberKey(key));

      rowsById.set(siteId, {
        Id: siteId,
        Type: formatSiteType(typeEntry ? formatDetailValue(typeEntry[1]) : ''),
        City: cityEntry ? formatDetailValue(cityEntry[1]) : '-',
        Street: streetEntry ? formatDetailValue(streetEntry[1]) : '-',
        BuildingNumber: buildingEntry ? formatDetailValue(buildingEntry[1]) : '-',
      });
    });

  return Array.from(rowsById.values());
}

function isHostColumn(normalizedColumn: string) {
  return normalizedColumn === 'host' || normalizedColumn === 'hostname' || normalizedColumn === 'equipmenthost';
}

function isSeqNumColumn(normalizedColumn: string) {
  return normalizedColumn === 'seqnum'
    || normalizedColumn === 'seqnumber'
    || normalizedColumn === 'seq_num'
    || (normalizedColumn.includes('seq') && normalizedColumn.includes('num'));
}

function isPortIdColumn(normalizedColumn: string) {
  return normalizedColumn === 'id'
    || normalizedColumn === 'portid'
    || (normalizedColumn.includes('port') && normalizedColumn.includes('id'));
}

function normalizeConnectOptions(payload: unknown, fallbackHost: string) {
  const data = getApiData(payload);
  const arrayCandidates: unknown[][] = [];
  const options: ConnectOptionState[] = [];
  let resolvedHost = fallbackHost.trim();

  const collectArrays = (source: unknown) => {
    if (Array.isArray(source)) {
      arrayCandidates.push(source);
      return;
    }

    if (!isRecord(source)) {
      return;
    }

    Object.values(source).forEach(value => {
      if (Array.isArray(value)) {
        arrayCandidates.push(value);
        return;
      }

      if (isRecord(value)) {
        collectArrays(value);
      }
    });
  };

  const collectFromRecord = (record: Record<string, unknown>) => {
    let optionId = '';
    let optionHost = '';
    let seqNum = '';

    Object.entries(record).forEach(([key, value]) => {
      const normalizedKey = normalizeKeyName(key);
      const formattedValue = formatDetailFieldValue(key, value);

      if (formattedValue === '-') {
        return;
      }

      if (!resolvedHost && isHostColumn(normalizedKey)) {
        resolvedHost = formattedValue;
      }

      if (!optionHost && isHostColumn(normalizedKey)) {
        optionHost = formattedValue;
      }

      if (!optionId && isPortIdColumn(normalizedKey)) {
        optionId = formattedValue;
      }

      if (!seqNum && isSeqNumColumn(normalizedKey)) {
        seqNum = formattedValue;
      }
    });

    if (seqNum) {
      options.push({
        id: optionId || seqNum,
        host: optionHost || resolvedHost,
        seqNum,
      });
    }
  };

  if (Array.isArray(data)) {
    arrayCandidates.push(data);
  }

  if (isRecord(data)) {
    collectFromRecord(data);
    collectArrays(data);
  }

  arrayCandidates.forEach(candidate => {
    candidate.forEach(item => {
      if (isRecord(item)) {
        collectFromRecord(item);
        return;
      }

      if ((typeof item === 'string' || typeof item === 'number') && formatDetailValue(item) !== '-') {
        options.push({
          id: formatDetailValue(item),
          host: resolvedHost,
          seqNum: formatDetailValue(item),
        });
      }
    });
  });

  const uniqueOptions = Array.from(new Map(
    options
      .filter(option => option.id && option.id !== '-' && option.seqNum && option.seqNum !== '-')
      .map(option => [option.id, option]),
  ).values());

  return {
    host: resolvedHost || fallbackHost.trim(),
    options: uniqueOptions,
  };
}

function normalizeEquipmentTypeOptions(payload: unknown) {
  const data = getApiData(payload);

  const values = Array.isArray(data)
    ? data
    : isRecord(data)
      ? Object.values(data).find(value => Array.isArray(value)) ?? []
      : [];

  if (!Array.isArray(values)) {
    return [] as EquipmentTypeOption[];
  }

  return values
    .map((item, index) => {
      if (typeof item === 'string' || typeof item === 'number') {
        const id = String(item);
        return {
          id,
          label: equipmentTypeNames[id] ?? id,
        };
      }

      if (!isRecord(item)) {
        return null;
      }

      const entries = Object.entries(item);
      const idEntry = entries.find(([key]) => {
        const normalizedKey = normalizeKeyName(key);
        return normalizedKey === 'id'
          || normalizedKey === 'typeid'
          || normalizedKey === 'equipmenttypeid'
          || normalizedKey === 'equipmentid';
      });
      const labelEntry = entries.find(([key]) => {
        const normalizedKey = normalizeKeyName(key);
        return normalizedKey === 'name'
          || normalizedKey === 'label'
          || normalizedKey === 'title'
          || normalizedKey === 'type'
          || normalizedKey === 'typename'
          || normalizedKey === 'equipmenttype';
      });

      const fallbackId = String(index + 1);
      const rawId = idEntry ? formatDetailValue(idEntry[1]) : fallbackId;
      const rawLabel = labelEntry ? formatDetailValue(labelEntry[1]) : rawId;

      return {
        id: rawId,
        label: equipmentTypeNames[rawLabel] ?? equipmentTypeNames[rawId] ?? rawLabel,
      };
    })
    .filter((option): option is EquipmentTypeOption => option !== null);
}

function resolveEquipmentTypeId(option: EquipmentTypeOption) {
  const directId = Number.parseInt(option.id, 10);

  if (Number.isInteger(directId)) {
    return directId;
  }

  const byOptionId = equipmentTypeIdsByName[normalizeKeyName(option.id)];

  if (Number.isInteger(byOptionId)) {
    return byOptionId;
  }

  const byOptionLabel = equipmentTypeIdsByName[normalizeKeyName(option.label)];

  if (Number.isInteger(byOptionLabel)) {
    return byOptionLabel;
  }

  return null;
}

function normalizePortRows(payload: unknown, equipmentId?: string, equipmentHost?: string) {
  const data = getApiData(payload);

  if (!isRecord(data)) {
    return [] as Record<string, string>[];
  }

  const arrayCandidates: Array<{ key: string; value: unknown[] }> = [];

  const collectPortArrays = (source: unknown) => {
    if (!isRecord(source)) {
      return;
    }

    Object.entries(source).forEach(([key, value]) => {
      if (Array.isArray(value) && /port|ports/i.test(key) && value.some(item => isRecord(item))) {
        arrayCandidates.push({ key, value });
        return;
      }

      if (isRecord(value)) {
        collectPortArrays(value);
      }
    });
  };

  collectPortArrays(data);

  const preferredArray = arrayCandidates.find(({ key }) => /port|ports/i.test(key));

  if (!preferredArray) {
    return [] as Record<string, string>[];
  }

  const rawRows = preferredArray.value.filter((item): item is Record<string, unknown> => isRecord(item));
  const filteredRows = rawRows.filter(row => {
    const entries = Object.entries(row);
    const matchesEquipmentId = equipmentId
      ? entries.some(([key, value]) => {
        const normalizedKey = normalizeKeyName(key);
        const formattedValue = formatDetailFieldValue(key, value);
        return (normalizedKey === 'equipmentid'
          || normalizedKey === 'deviceid'
          || normalizedKey === 'parentequipmentid'
          || (normalizedKey.includes('equipment') && normalizedKey.includes('id')))
          && formattedValue === equipmentId;
      })
      : false;
    const matchesEquipmentHost = equipmentHost
      ? entries.some(([key, value]) => {
        const normalizedKey = normalizeKeyName(key);
        const formattedValue = formatDetailFieldValue(key, value);
        return (normalizedKey === 'host' || normalizedKey === 'hostname' || normalizedKey === 'equipmenthost')
          && formattedValue === equipmentHost;
      })
      : false;

    if (!equipmentId && !equipmentHost) {
      return true;
    }

    return matchesEquipmentId || matchesEquipmentHost;
  });

  const rowsToRender = filteredRows.length > 0 ? filteredRows : rawRows;

  return rowsToRender.map(row => Object.fromEntries(
    Object.entries(row)
      .filter(([key, value]) => !Array.isArray(value) && !isRecord(value) && !isSiteIdKey(key))
      .map(([key, value]) => {
        if (normalizeKeyName(key) === 'type') {
          const typeValue = formatDetailValue(value);
          const portTypeValue = typeValue === '1' ? 'SFP' : typeValue === '2' ? 'GPON' : typeValue;
          return [prettifyKey(key), portTypeValue];
        }

        if (normalizeKeyName(key) === 'status') {
          const statusValue = formatDetailValue(value);
          const portStatusValue = statusValue === '0'
            ? 'Planned'
            : statusValue === '1'
              ? 'Free'
              : statusValue === '2'
                ? 'Not working port'
                : statusValue === '3'
                  ? 'Linked'
                  : statusValue;
          return [prettifyKey(key), portStatusValue];
        }

        return [prettifyKey(key), formatDetailFieldValue(key, value)];
      }),
  ));
}

function extractEquipmentConfig(payload: unknown, fallback: EquipmentConfigForm): EquipmentConfigForm {
  const data = getApiData(payload);

  if (!isRecord(data)) {
    return fallback;
  }

  const sources: Record<string, unknown>[] = [data];

  Object.values(data).forEach(value => {
    if (isRecord(value)) {
      sources.push(value);
    }
  });

  const resolveField = (field: keyof EquipmentConfigForm) => {
    const entry = sources
      .flatMap(source => Object.entries(source))
      .find(([key]) => normalizeKeyName(key) === field);

    if (!entry) {
      return fallback[field];
    }

    return toEditableEquipmentValue(formatDetailFieldValue(entry[0], entry[1]));
  };

  return {
    host: resolveField('host'),
    ip: resolveField('ip'),
    mac: resolveField('mac'),
  };
}

function getEquipmentRowValue(row: Record<string, string>, normalizedField: string) {
  const match = Object.entries(row).find(([column]) => normalizeKeyName(column) === normalizedField);
  return match?.[1] ?? '';
}

function getEquipmentRowId(row: Record<string, string>) {
  return getEquipmentRowValue(row, 'id');
}

function getEquipmentRowKey(row: Record<string, string>) {
  return getEquipmentRowId(row) || getEquipmentRowValue(row, 'host');
}

function toEditableEquipmentValue(value: string) {
  return value === '-' ? '' : value;
}

function applyEquipmentDraft(row: Record<string, string>, draft?: Partial<EquipmentConfigForm>) {
  if (!draft) {
    return row;
  }

  const nextRow = { ...row };

  (['host', 'ip', 'mac'] as const).forEach(field => {
    if (draft[field] === undefined) {
      return;
    }

    const currentColumn = Object.keys(nextRow).find(column => normalizeKeyName(column) === field);
    const nextValue = draft[field] || '-';

    if (currentColumn) {
      nextRow[currentColumn] = nextValue;
      return;
    }

    nextRow[prettifyKey(field)] = nextValue;
  });

  return nextRow;
}

function isPortUpValue(value: string) {
  return /^up\b/i.test(value.trim());
}

function isDirectionColumn(normalizedColumn: string) {
  return normalizedColumn.includes('direction')
    || normalizedColumn.includes('direaction')
    || normalizedColumn === 'dir'
    || normalizedColumn === 'portdir';
}

function isStatusLinkedValue(value: string) {
  const normalizedValue = normalizeKeyName(value);
  return normalizedValue === 'linked' || normalizedValue === 'linked3' || value.trim() === '3';
}

function isStatusColumn(normalizedColumn: string) {
  return normalizedColumn === 'status' || normalizedColumn.includes('status');
}

function isUpPortWithLinkedStatus(row: Record<string, string>) {
  let isDirectionUpPort = false;
  let isLinkedStatus = false;

  for (const [column, value] of Object.entries(row)) {
    const normalizedColumn = normalizeKeyName(column);

    if (isDirectionColumn(normalizedColumn)) {
      isDirectionUpPort = isPortUpValue(value) || isDirectionUpPort;
      continue;
    }

    if (isStatusColumn(normalizedColumn)) {
      isLinkedStatus = isStatusLinkedValue(value) || isLinkedStatus;
    }
  }

  return isDirectionUpPort && isLinkedStatus;
}

function getPortSeqNum(row: Record<string, string>) {
  const seqEntry = Object.entries(row).find(([column]) => isSeqNumColumn(normalizeKeyName(column)));
  return seqEntry ? String(seqEntry[1]).trim() : '';
}

function getLastUpPortSeqNum(rows: Record<string, string>[]) {
  let lastUpSeqNum = '';

  rows.forEach(row => {
    const isUpPort = Object.entries(row).some(([column, value]) => isDirectionColumn(normalizeKeyName(column)) && isPortUpValue(value));

    if (!isUpPort) {
      return;
    }

    const seqNum = getPortSeqNum(row);

    if (seqNum && seqNum !== '-') {
      lastUpSeqNum = seqNum;
    }
  });

  return lastUpSeqNum;
}

function getLastUpPortSeqNumFromPayload(payload: unknown, equipmentId?: string, equipmentHost?: string) {
  const data = getApiData(payload);

  if (!isRecord(data)) {
    return '';
  }

  const arrayCandidates: Array<{ key: string; value: unknown[] }> = [];

  const collectPortArrays = (source: unknown) => {
    if (!isRecord(source)) {
      return;
    }

    Object.entries(source).forEach(([key, value]) => {
      if (Array.isArray(value) && /port|ports/i.test(key) && value.some(item => isRecord(item))) {
        arrayCandidates.push({ key, value });
        return;
      }

      if (isRecord(value)) {
        collectPortArrays(value);
      }
    });
  };

  collectPortArrays(data);

  const preferredArray = arrayCandidates.find(({ key }) => /port|ports/i.test(key));

  if (!preferredArray) {
    return '';
  }

  const rawRows = preferredArray.value.filter((item): item is Record<string, unknown> => isRecord(item));
  const filteredRows = rawRows.filter(row => {
    const entries = Object.entries(row);
    const matchesEquipmentId = equipmentId
      ? entries.some(([key, value]) => {
        const normalizedKey = normalizeKeyName(key);
        const formattedValue = formatDetailFieldValue(key, value);
        return (normalizedKey === 'equipmentid'
          || normalizedKey === 'deviceid'
          || normalizedKey === 'parentequipmentid'
          || (normalizedKey.includes('equipment') && normalizedKey.includes('id')))
          && formattedValue === equipmentId;
      })
      : false;
    const matchesEquipmentHost = equipmentHost
      ? entries.some(([key, value]) => {
        const normalizedKey = normalizeKeyName(key);
        const formattedValue = formatDetailFieldValue(key, value);
        return isHostColumn(normalizedKey) && formattedValue === equipmentHost;
      })
      : false;

    if (!equipmentId && !equipmentHost) {
      return true;
    }

    return matchesEquipmentId || matchesEquipmentHost;
  });

  const sourceRows = filteredRows.length > 0 ? filteredRows : rawRows;
  let lastUpSeqNum = '';

  sourceRows.forEach(row => {
    const isUpPort = Object.entries(row).some(([column, value]) => isDirectionColumn(normalizeKeyName(column)) && isPortUpValue(formatDetailValue(value)));

    if (!isUpPort) {
      return;
    }

    const seqEntry = Object.entries(row).find(([column]) => isSeqNumColumn(normalizeKeyName(column)) || normalizeKeyName(column) === 'id');
    const seqNum = seqEntry ? formatDetailValue(seqEntry[1]).trim() : '';

    if (seqNum && seqNum !== '-') {
      lastUpSeqNum = seqNum;
    }
  });

  return lastUpSeqNum;
}

function hasEquipmentConfigChanges(current: EquipmentConfigForm, original: EquipmentConfigForm) {
  return current.ip.trim() !== original.ip.trim()
    || normalizeMacAddress(current.mac.trim()) !== normalizeMacAddress(original.mac.trim());
}

function getSessionName(payload: unknown, email: string) {
  if (payload && typeof payload === 'object') {
    const data = (payload as { Data?: unknown; data?: unknown }).Data
      ?? (payload as { Data?: unknown; data?: unknown }).data;

    if (data && typeof data === 'object') {
      const name = (data as { name?: unknown; fullName?: unknown; userName?: unknown; email?: unknown }).name
        ?? (data as { name?: unknown; fullName?: unknown; userName?: unknown; email?: unknown }).fullName
        ?? (data as { name?: unknown; fullName?: unknown; userName?: unknown; email?: unknown }).userName
        ?? (data as { name?: unknown; fullName?: unknown; userName?: unknown; email?: unknown }).email;

      if (typeof name === 'string' && name.trim()) {
        return name;
      }
    }
  }

  const emailUser = email.split('@')[0]?.trim();
  return emailUser || email;
}

export default function App() {
  const citiesFetchedRef = useRef(false);

  const [session, setSession] = useState<SessionUser | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeBtn, setActiveBtn] = useState(sidebarButtons[0]);
  const [view, setView] = useState<AppView>('dashboard');
  const [cities, setCities] = useState<City[]>([]);
  const [streets, setStreets] = useState<Street[]>([]);
  const [allSites, setAllSites] = useState<Site[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [buildingOptions, setBuildingOptions] = useState<string[]>([]);

  const [selectedCity, setSelectedCity] = useState('');
  const [selectedStreet, setSelectedStreet] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState('');
  const [selectedStreetName, setSelectedStreetName] = useState('');
  const [createSiteCity, setCreateSiteCity] = useState('');
  const [createSiteStreet, setCreateSiteStreet] = useState('');
  const [createSiteBuilding, setCreateSiteBuilding] = useState('');
  const [createSiteType, setCreateSiteType] = useState('');
  const [createSiteComments, setCreateSiteComments] = useState('');
  const [createSiteCities, setCreateSiteCities] = useState<City[]>([]);
  const [createSiteStreets, setCreateSiteStreets] = useState<Street[]>([]);
  const [createSiteLoading, setCreateSiteLoading] = useState(false);
  const [createSiteSaving, setCreateSiteSaving] = useState(false);
  const [createSiteError, setCreateSiteError] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedSiteInfo, setSelectedSiteInfo] = useState<Site | null>(null);
  const [siteDetailPayload, setSiteDetailPayload] = useState<unknown>(null);
  const [siteDetailLoading, setSiteDetailLoading] = useState(false);
  const [siteDetailError, setSiteDetailError] = useState('');
  const [siteAssignmentsPayload, setSiteAssignmentsPayload] = useState<unknown>(null);
  const [siteAssignmentsLoading, setSiteAssignmentsLoading] = useState(false);
  const [siteAssignmentsError, setSiteAssignmentsError] = useState('');
  const [equipmentDetailPayload, setEquipmentDetailPayload] = useState<unknown>(null);
  const [equipmentDetailLoading, setEquipmentDetailLoading] = useState(false);
  const [equipmentDetailError, setEquipmentDetailError] = useState('');
  const [selectedEquipmentHost, setSelectedEquipmentHost] = useState('');
  const [selectedEquipmentId, setSelectedEquipmentId] = useState('');
  const [selectedEquipmentKey, setSelectedEquipmentKey] = useState('');
  const [selectedEquipmentConfig, setSelectedEquipmentConfig] = useState<EquipmentConfigForm>({ host: '', ip: '', mac: '' });
  const [loadedEquipmentConfig, setLoadedEquipmentConfig] = useState<EquipmentConfigForm>({ host: '', ip: '', mac: '' });
  const [equipmentDrafts, setEquipmentDrafts] = useState<Record<string, Partial<EquipmentConfigForm>>>({});
  const [equipmentConfigStatus, setEquipmentConfigStatus] = useState('');
  const [equipmentConfigSaving, setEquipmentConfigSaving] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<FeedbackModalState>({
    isOpen: false,
    tone: 'success',
    title: '',
    message: '',
  });
  const [availabilityModal, setAvailabilityModal] = useState<AvailabilityModalState>({
    isOpen: false,
  });
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<DeleteConfirmModalState>({
    isOpen: false,
    message: 'are you shore want delete this equipment',
  });
  const [findEquipmentModal, setFindEquipmentModal] = useState<FindEquipmentModalState>({
    isOpen: false,
    host: '',
    error: '',
    isLoading: false,
  });
  const [findLinecodeModal, setFindLinecodeModal] = useState<FindLinecodeModalState>({
    isOpen: false,
    linecode: '',
    error: '',
    isLoading: false,
  });
  const [assignableSites, setAssignableSites] = useState<AssignableSiteRow[]>([]);
  const [assignableSitesLoading, setAssignableSitesLoading] = useState(false);
  const [assignableSitesError, setAssignableSitesError] = useState('');
  const [selectedAssignableSiteIds, setSelectedAssignableSiteIds] = useState<number[]>([]);
  const [assignSitesModalOpen, setAssignSitesModalOpen] = useState(false);
  const [assignSitesSaving, setAssignSitesSaving] = useState(false);
  const [equipmentTypeOptions, setEquipmentTypeOptions] = useState<EquipmentTypeOption[]>([]);
  const [equipmentTypeModalOpen, setEquipmentTypeModalOpen] = useState(false);
  const [equipmentTypeLoading, setEquipmentTypeLoading] = useState(false);
  const [equipmentTypeError, setEquipmentTypeError] = useState('');
  const [equipmentTypeSaving, setEquipmentTypeSaving] = useState(false);
  const [selectedEquipmentTypeId, setSelectedEquipmentTypeId] = useState('');
  const [connectOptionsModalOpen, setConnectOptionsModalOpen] = useState(false);
  const [connectOptionsLoading, setConnectOptionsLoading] = useState(false);
  const [connectOptionsError, setConnectOptionsError] = useState('');
  const [connectOptionsSiteId, setConnectOptionsSiteId] = useState<number | null>(null);
  const [connectOptionsHost, setConnectOptionsHost] = useState('');
  const [connectOptions, setConnectOptions] = useState<ConnectOptionState[]>([]);
  const [connectOptionsSaving, setConnectOptionsSaving] = useState(false);
  const [selectedConnectPortId, setSelectedConnectPortId] = useState('');
  const [selectedConnectSeqNum, setSelectedConnectSeqNum] = useState('');
  const [telAvivTrafficSeries, setTelAvivTrafficSeries] = useState(telAvivTrafficData);
  const [telAvivTrafficUpdatedAt, setTelAvivTrafficUpdatedAt] = useState(() => new Date());
  const [portMapHost, setPortMapHost] = useState('');
  const [portMapPort, setPortMapPort] = useState('');
  const [portMapLoading, setPortMapLoading] = useState(false);
  const [visiblePortMapTrace, setVisiblePortMapTrace] = useState<PortMapTrace | null>(null);

  const activeAggregationCount = 12;
  const activeBuildingCount = 125;
  const activeCustomerCount = 261;
  const newCustomerCount = 8;

  const dashboardStats = [
    { id: 'aggregations', label: 'Actives AGGREGATIONS', value: activeAggregationCount, icon: 'AGGREGATIONS' },
    { id: 'buildings', label: 'Actives BUILDINGS', value: activeBuildingCount, icon: 'BUILDINGS' },
    { id: 'customers', label: 'Actives CUSTOMERS', value: activeCustomerCount, icon: 'CUSTOMERS' },
    { id: 'new-customers', label: 'New CUSTOMERS (Month)', value: newCustomerCount, icon: 'NEW' },
  ];
  const statsTrendPoints = buildStatsTrendPoints(statsTrendData);
  const telAvivTrafficPoints = buildStatsTrendPoints(telAvivTrafficSeries);
  const telAvivTrafficPeak = Math.max(...telAvivTrafficSeries);
  const telAvivTrafficUpdatedLabel = telAvivTrafficUpdatedAt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const siteComments = getSiteComments(siteDetailPayload);
  const detailActivityState = getPrimarySiteActivityState(siteDetailPayload, selectedSiteInfo?.Active);
  const detailSections = buildDetailSections(siteDetailPayload, selectedStreetName);
  const equipmentRows = normalizeEquipmentRows(siteDetailPayload).map(row => applyEquipmentDraft(row, equipmentDrafts[getEquipmentRowKey(row)]));
  const selectedEquipmentRow = equipmentRows.find(row => getEquipmentRowKey(row) === selectedEquipmentKey);
  const equipmentColumns = (() => {
    const columns = Array.from(new Set(equipmentRows.flatMap(row => Object.keys(row))))
      .filter(column => !isSiteIdKey(column));
    const idColumns = columns.filter(column => normalizeKeyName(column) === 'id');
    const hostColumns = columns.filter(column => normalizeKeyName(column) === 'host');
    const otherColumns = columns.filter(column => {
      const normalizedColumn = normalizeKeyName(column);
      return normalizedColumn !== 'id' && normalizedColumn !== 'host';
    });

    return [...idColumns, ...hostColumns, ...otherColumns];
  })();
  const assignedSiteRows = normalizeAssignedSiteRows(siteAssignmentsPayload, selectedSiteInfo?.Id);
  const assignedSiteColumns = Array.from(new Set(assignedSiteRows.flatMap(row => Object.keys(row))));
  const assignedConnectSiteId = getAssignedToSiteId(siteDetailPayload, selectedSiteInfo?.Id);
  const hasSelectedAssignableSites = selectedAssignableSiteIds.length > 0;
  const areAllAssignableSitesSelected = assignableSites.length > 0
    && assignableSites.every(site => selectedAssignableSiteIds.includes(site.Id));
  const selectedEquipmentType = equipmentTypeOptions.find(option => option.id === selectedEquipmentTypeId) ?? null;
  const portRows = normalizePortRows(equipmentDetailPayload, selectedEquipmentId, selectedEquipmentConfig.host || selectedEquipmentHost);
  const portColumns = Array.from(new Set(portRows.flatMap(row => Object.keys(row))))
    .filter(column => normalizeKeyName(column) !== 'equipmentid');
  const hasConfigChanges = hasEquipmentConfigChanges(selectedEquipmentConfig, loadedEquipmentConfig);
  const hasUpLinkedPort = portRows.some(row => isUpPortWithLinkedStatus(row));
  const isSaveConfigurationDisabled = equipmentConfigSaving || equipmentDetailLoading || !hasConfigChanges;
  const isCreateSiteButtonDisabled = createSiteLoading || createSiteSaving || !createSiteCity || !createSiteStreet || !createSiteBuilding || !createSiteType;
  const isBuildingSite = selectedSiteInfo?.Type === '1';
  const canActivateSite = isBuildingSite && detailActivityState !== 'active' && !siteDetailLoading;
  const canActivateEquipment = Boolean(
    hasUpLinkedPort
    && selectedEquipmentConfig.ip.trim()
    && selectedEquipmentConfig.mac.trim(),
  );
  const canOpenConnectOptions = Boolean(assignedConnectSiteId && !equipmentDetailLoading && !equipmentConfigSaving);
  const selectedUpPortSeqNum = getLastUpPortSeqNumFromPayload(
    equipmentDetailPayload,
    selectedEquipmentId,
    selectedEquipmentConfig.host || selectedEquipmentHost,
  ) || getLastUpPortSeqNum(portRows);
  const detailHeading = getSiteDetailHeading(selectedSiteInfo);
  const topbarTitle = view === 'site-detail'
    ? 'Site Details'
    : view === 'equipment-host-detail'
      ? 'Equipment Host'
      : view === 'create-site'
        ? 'Create Site'
        : view === 'full-stats'
          ? 'Full Stats'
          : view === 'port-map'
            ? 'Port Map'
          : 'Dashboard';
  const topbarSubtitle = view === 'site-detail'
    ? detailHeading
    : view === 'equipment-host-detail'
      ? selectedEquipmentConfig.host || selectedEquipmentHost || 'Host details'
      : view === 'create-site'
        ? 'New Site Form'
        : view === 'full-stats'
          ? 'Operational Overview'
          : view === 'port-map'
            ? 'Connection Mapping'
          : 'Fiber Availability';
  const portMapTrace = visiblePortMapTrace;
  const showFeedbackModal = (tone: FeedbackModalState['tone'], title: string, message: string) => {
    setFeedbackModal({
      isOpen: true,
      tone,
      title,
      message,
    });
  };

  const closeFeedbackModal = () => {
    setFeedbackModal(previous => ({
      ...previous,
      isOpen: false,
    }));
  };

  const showAvailabilityModal = () => {
    setAvailabilityModal({
      isOpen: true,
    });
  };

  const closeAvailabilityModal = () => {
    setAvailabilityModal({
      isOpen: false,
    });
  };

  const onPortMapHostChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setPortMapHost(event.target.value);
    setVisiblePortMapTrace(null);
  };

  const onPortMapPortChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setPortMapPort(event.target.value);
    setVisiblePortMapTrace(null);
  };

  useEffect(() => {
    if (view !== 'full-stats') {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setTelAvivTrafficSeries(previous => buildNextTrafficData(previous));
      setTelAvivTrafficUpdatedAt(new Date());
    }, 60000);

    return () => window.clearInterval(intervalId);
  }, [view]);

  useEffect(() => {
    if (view !== 'port-map') {
      setPortMapLoading(false);
      setVisiblePortMapTrace(null);
      return undefined;
    }

    const nextTrace = getStaticPortMapTrace(portMapHost, portMapPort);

    if (!nextTrace) {
      setPortMapLoading(false);
      setVisiblePortMapTrace(null);
      return undefined;
    }

    setPortMapLoading(true);
    setVisiblePortMapTrace(null);

    const timeoutId = window.setTimeout(() => {
      setVisiblePortMapTrace(nextTrace);
      setPortMapLoading(false);
    }, 2000);

    return () => window.clearTimeout(timeoutId);
  }, [view, portMapHost, portMapPort]);

  const openFindEquipmentModal = () => {
    setFindEquipmentModal({
      isOpen: true,
      host: '',
      error: '',
      isLoading: false,
    });
  };

  const closeFindEquipmentModal = () => {
    setFindEquipmentModal(previous => ({
      ...previous,
      isOpen: false,
      error: '',
      isLoading: false,
    }));
  };

  const openFindLinecodeModal = () => {
    setFindLinecodeModal({
      isOpen: true,
      linecode: '',
      error: '',
      isLoading: false,
    });
  };

  const closeFindLinecodeModal = () => {
    setFindLinecodeModal(previous => ({
      ...previous,
      isOpen: false,
      error: '',
      isLoading: false,
    }));
  };

  const openDeleteConfirmModal = () => {
    const equipmentHost = selectedEquipmentConfig.host.trim() || selectedEquipmentHost.trim();
    const equipmentId = selectedEquipmentId.trim();
    const equipmentLabel = equipmentHost
      ? `${equipmentHost}${equipmentId ? ` (ID ${equipmentId})` : ''}`
      : equipmentId
        ? `ID ${equipmentId}`
        : 'this equipment';

    setDeleteConfirmModal({
      isOpen: true,
      message: `Are you sure you want to delete ${equipmentLabel}?`,
    });
  };

  const closeDeleteConfirmModal = () => {
    setDeleteConfirmModal(previous => ({
      ...previous,
      isOpen: false,
    }));
  };

  const closeConnectOptionsModal = () => {
    setConnectOptionsModalOpen(false);
    setConnectOptionsLoading(false);
    setConnectOptionsSaving(false);
    setConnectOptionsError('');
    setConnectOptionsSiteId(null);
    setConnectOptionsHost('');
    setConnectOptions([]);
    setSelectedConnectPortId('');
    setSelectedConnectSeqNum('');
  };

  const closeAssignSitesModal = () => {
    setAssignSitesModalOpen(false);
    setAssignableSites([]);
    setAssignableSitesLoading(false);
    setAssignableSitesError('');
    setSelectedAssignableSiteIds([]);
    setAssignSitesSaving(false);
  };

  const closeEquipmentTypeModal = () => {
    setEquipmentTypeModalOpen(false);
    setEquipmentTypeOptions([]);
    setEquipmentTypeLoading(false);
    setEquipmentTypeError('');
    setEquipmentTypeSaving(false);
    setSelectedEquipmentTypeId('');
  };

  const openEquipmentTypeModal = async () => {
    setEquipmentTypeModalOpen(true);
    setEquipmentTypeOptions([]);
    setEquipmentTypeLoading(true);
    setEquipmentTypeError('');
    setEquipmentTypeSaving(false);
    setSelectedEquipmentTypeId('');

    let fallbackMessage = 'Failed to load equipment types.';

    try {
      const { response, payload } = await apiRequest('/backend/getAllTypeEquipment');

      if (isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) {
        const options = normalizeEquipmentTypeOptions(payload);
        setEquipmentTypeOptions(options);

        if (!options.length) {
          setEquipmentTypeError('No equipment types were returned from the server.');
        }

        return;
      }

      fallbackMessage = getResponseMessage(payload) || fallbackMessage;
      setEquipmentTypeError(fallbackMessage);
    } catch (requestError) {
      setEquipmentTypeError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setEquipmentTypeLoading(false);
    }
  };

  const onCreateEquipmentType = async () => {
    if (!selectedSiteInfo || !selectedEquipmentType) {
      return;
    }

    const equipmentId = resolveEquipmentTypeId(selectedEquipmentType);

    if (equipmentId === null) {
      setEquipmentTypeError('The selected equipment type is invalid.');
      return;
    }

    setEquipmentTypeSaving(true);
    setEquipmentTypeError('');

    try {
      const { response, payload } = await createEquipment(selectedSiteInfo.Id, equipmentId);

      if (!isRequestSuccess(response.status, payload) && getStatusCode(payload) !== 0) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to create equipment.';
        setEquipmentTypeError(message);
        return;
      }

      closeEquipmentTypeModal();
      await onOpenSiteDetails(selectedSiteInfo);
      showFeedbackModal('success', 'Equipment Created', `${selectedEquipmentType.label} was added to site #${selectedSiteInfo.Id}.`);
    } catch (requestError) {
      setEquipmentTypeError(getApiErrorMessage(requestError, 'Failed to create equipment.'));
    } finally {
      setEquipmentTypeSaving(false);
    }
  };

  const onOpenConnectOptions = async () => {
    if (!selectedEquipmentKey) {
      showFeedbackModal('error', 'Connect Failed', 'No equipment row is selected yet.');
      return;
    }

    if (!assignedConnectSiteId) {
      showFeedbackModal('error', 'Connect Failed', 'No assigned site was found for this equipment.');
      return;
    }

    const candidatePaths = [
      `/backend/getOptionsConnect?site=${assignedConnectSiteId}`,
    ];
    const fallbackHost = selectedEquipmentConfig.host.trim() || selectedEquipmentHost.trim();

    setConnectOptionsModalOpen(true);
    setConnectOptionsLoading(true);
    setConnectOptionsError('');
    setConnectOptionsSiteId(assignedConnectSiteId);
    setConnectOptionsHost(fallbackHost);
    setConnectOptions([]);
    setConnectOptionsSaving(false);
    setSelectedConnectPortId('');
    setSelectedConnectSeqNum('');

    let fallbackMessage = 'Failed to load network connect options.';

    try {
      for (const path of candidatePaths) {
        const { response, payload } = await apiRequest(path);

        if (!isRequestSuccess(response.status, payload) && getStatusCode(payload) !== 0) {
          fallbackMessage = getResponseMessage(payload) || fallbackMessage;
          continue;
        }

        const normalized = normalizeConnectOptions(payload, fallbackHost);

        setConnectOptionsHost(normalized.host || fallbackHost);
        setConnectOptions(normalized.options);
        setSelectedConnectPortId(normalized.options[0]?.id ?? '');
        setSelectedConnectSeqNum(normalized.options[0]?.seqNum ?? '');

        if (!normalized.options.length) {
          setConnectOptionsError('No port number options were returned from the server.');
        }

        return;
      }

      setConnectOptionsError(fallbackMessage);
    } catch (requestError) {
      setConnectOptionsError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setConnectOptionsLoading(false);
    }
  };

  const onConfirmConnectOption = async () => {
    if (!selectedConnectPortId || !selectedConnectSeqNum) {
      setConnectOptionsError('Select a port number before continuing.');
      return;
    }

    if (!selectedSiteInfo) {
      setConnectOptionsError('The equipment site could not be determined.');
      return;
    }

    if (!selectedUpPortSeqNum) {
      setConnectOptionsError('No UP port was found for this equipment.');
      return;
    }

    const currentEquipmentRow = selectedEquipmentRow;

    if (!currentEquipmentRow) {
      setConnectOptionsError('The selected equipment row could not be refreshed.');
      return;
    }

    setConnectOptionsSaving(true);
    setConnectOptionsError('');

    try {
      const query = new URLSearchParams({
        site: String(selectedSiteInfo.Id),
        port: selectedConnectPortId,
        port_up: selectedUpPortSeqNum,
        type: '3',
      });
      const { response, payload } = await apiRequest(`/backend/linkPorts?${query.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          site: selectedSiteInfo.Id,
          port: selectedConnectPortId,
          port_up: selectedUpPortSeqNum,
          type: 3,
        }),
      });

      const linkedPortNumber = extractSixDigitNumber(payload);

      if (linkedPortNumber) {
        closeConnectOptionsModal();
        await reloadCurrentEquipmentDetails(currentEquipmentRow);
        showFeedbackModal('success', 'Ports Connected', `Port number ${selectedConnectSeqNum} was linked with UP port ${selectedUpPortSeqNum}. Result: ${linkedPortNumber}.`);
        return;
      }

      if (!isRequestSuccess(response.status, payload) && getStatusCode(payload) !== 0) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to connect the selected port.';
        setConnectOptionsError(message);
        return;
      }

      setConnectOptionsError('Server did not return a 6-digit number for the linked port.');
    } catch (requestError) {
      setConnectOptionsError(getApiErrorMessage(requestError, 'Failed to connect the selected port.'));
    } finally {
      setConnectOptionsSaving(false);
    }
  };

  const fetchAssignableSites = async () => {
    if (!selectedSiteInfo) {
      return;
    }

    setAssignSitesModalOpen(true);
    setAssignableSites([]);
    setAssignableSitesLoading(true);
    setAssignableSitesError('');
    setSelectedAssignableSiteIds([]);

    let fallbackMessage = 'Failed to load sites.';

    try {
      const { response, payload } = await apiRequest('/backend/getAllSites');

      if (isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) {
        setAssignableSites(normalizeAssignableSiteRows(payload, selectedSiteInfo.Id));
        return;
      }

      fallbackMessage = getResponseMessage(payload) || fallbackMessage;
      setAssignableSitesError(fallbackMessage);
    } catch (requestError) {
      setAssignableSitesError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setAssignableSitesLoading(false);
    }
  };

  const toggleAssignableSiteSelection = (siteId: number) => {
    setSelectedAssignableSiteIds(previous => (
      previous.includes(siteId)
        ? previous.filter(id => id !== siteId)
        : [...previous, siteId]
    ));
  };

  const toggleAllAssignableSites = () => {
    setSelectedAssignableSiteIds(areAllAssignableSitesSelected ? [] : assignableSites.map(site => site.Id));
  };

  const onAssignSitesToCurrentSite = async () => {
    if (!selectedSiteInfo || !selectedAssignableSiteIds.length) {
      return;
    }

    setAssignSitesSaving(true);
    setAssignableSitesError('');
    let fallbackMessage = 'Failed to assign the selected sites.';

    try {
      for (const assignId of selectedAssignableSiteIds) {
        const { response, payload } = await apiRequest(
          `/backend/assignToData?siteId=${selectedSiteInfo.Id}&assignId=${assignId}`,
          {
            method: 'POST',
          },
        );

        if (!isRequestSuccess(response.status, payload) && getStatusCode(payload) !== 0) {
          fallbackMessage = getResponseMessage(payload) || fallbackMessage;
          setAssignableSitesError(fallbackMessage);
          return;
        }
      }

      await fetchSiteAssignments(selectedSiteInfo.Id);
      closeAssignSitesModal();
      showFeedbackModal('success', 'Sites Assigned', 'The selected sites were assigned successfully.');
    } catch (requestError) {
      setAssignableSitesError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setAssignSitesSaving(false);
    }
  };

  const onConfirmDeleteEquipment = async () => {
    if (!selectedEquipmentKey) {
      const message = 'No equipment row is selected yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Delete Failed', message);
      closeDeleteConfirmModal();
      return;
    }

    const equipmentId = Number.parseInt(selectedEquipmentId, 10);

    if (!Number.isInteger(equipmentId)) {
      const message = 'Equipment id is missing, so the equipment cannot be deleted yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Delete Failed', message);
      closeDeleteConfirmModal();
      return;
    }

    const equipmentHost = selectedEquipmentConfig.host.trim() || selectedEquipmentHost.trim();

    if (!equipmentHost) {
      const message = 'Equipment host is missing, so the equipment cannot be deleted yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Delete Failed', message);
      closeDeleteConfirmModal();
      return;
    }

    const currentSite = selectedSiteInfo;
    setEquipmentConfigSaving(true);
    setEquipmentConfigStatus('Deleting equipment...');
    closeFeedbackModal();

    try {
      const query = new URLSearchParams({
        id: String(equipmentId),
        host: equipmentHost,
      });
      const { response, payload } = await apiRequest(`/backend/deleteEquipment?${query.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: equipmentId,
          host: equipmentHost,
        }),
      });

      if (!isRequestSuccess(response.status, payload)) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to delete equipment.';
        setEquipmentConfigStatus(message);
        showFeedbackModal('error', 'Delete Failed', message);
        return;
      }

      setEquipmentDrafts(previous => {
        const nextDrafts = { ...previous };
        delete nextDrafts[selectedEquipmentKey];
        return nextDrafts;
      });
      setEquipmentConfigStatus('Equipment deleted.');
      closeDeleteConfirmModal();
      showFeedbackModal('success', 'Equipment Deleted', 'The equipment was deleted successfully.');

      if (currentSite) {
        await onOpenSiteDetails(currentSite);
      } else {
        setView('site-detail');
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to delete equipment.');
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Delete Failed', message);
    } finally {
      setEquipmentConfigSaving(false);
    }
  };
  const visibleSidebarButtons = sidebarButtons;

  const normalizeCities = (rawCities: RawCity[]): City[] => {
    return rawCities
      .map(city => {
        const cityId = city.CityId ?? city.cityId ?? city.Id ?? city.id;
        const cityName = city.CityName ?? city.cityName ?? city.Name ?? city.name;

        if (cityId === undefined || cityName === undefined) {
          return null;
        }

        return {
          CityId: Number(cityId),
          CityName: String(cityName),
        };
      })
      .filter((city): city is City => city !== null && !Number.isNaN(city.CityId));
  };

  const getCityList = (response: ApiResponse<RawCity[] | { cities?: RawCity[] }>): RawCity[] => {
    const payload = response.Data ?? response.data;

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload === 'object' && Array.isArray(payload.cities)) {
      return payload.cities;
    }

    return [];
  };

  const normalizeStreets = (rawStreets: RawStreet[]): Street[] => {
    return rawStreets
      .map(street => {
        const streetId = street.Id ?? street.id;
        const streetName = street.Name ?? street.name;

        if (streetId === undefined || streetName === undefined) {
          return null;
        }

        return {
          Id: Number(streetId),
          Name: String(streetName),
        };
      })
      .filter((street): street is Street => street !== null && !Number.isNaN(street.Id));
  };

  const getStreetList = (response: ApiResponse<RawStreet[] | { streets?: RawStreet[] }>): RawStreet[] => {
    const payload = response.Data ?? response.data;

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload === 'object' && Array.isArray(payload.streets)) {
      return payload.streets;
    }

    return [];
  };

  const normalizeSites = (rawSites: RawSite[]): Site[] => {
    return normalizeRawSites(rawSites);
  };

  const getSiteList = (response: ApiResponse<RawSite[] | { sites?: RawSite[] }>): RawSite[] => {
    const payload = response.Data ?? response.data;

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload === 'object' && Array.isArray(payload.sites)) {
      return payload.sites;
    }

    return [];
  };

  const filterSitesByBuilding = (siteList: Site[], building: string) => {
    if (!building) {
      return siteList;
    }

    return siteList.filter(site => site.HouseNumber === building);
  };

  const resetDashboardState = () => {
    setCities([]);
    setStreets([]);
    setAllSites([]);
    setSites([]);
    setBuildingOptions([]);
    setSelectedCity('');
    setSelectedStreet('');
    setSelectedBuilding('');
    setSelectedStreetName('');
    setActiveBtn(sidebarButtons[0]);
    setView('dashboard');
    setError('');
    setLoading(false);
    setSelectedSiteInfo(null);
    setSiteDetailPayload(null);
    setSiteDetailLoading(false);
    setSiteDetailError('');
    setEquipmentDetailPayload(null);
    setEquipmentDetailLoading(false);
    setEquipmentDetailError('');
    setSelectedEquipmentHost('');
    setSelectedEquipmentId('');
    setSelectedEquipmentKey('');
    setSelectedEquipmentConfig({ host: '', ip: '', mac: '' });
    setEquipmentDrafts({});
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    setPortMapHost('');
    setPortMapPort('');
    closeFindLinecodeModal();
    closeAvailabilityModal();
    closeEquipmentTypeModal();
    closeAssignSitesModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    citiesFetchedRef.current = false;
  };

  useEffect(() => {
    if (!session || citiesFetchedRef.current) {
      return;
    }

    citiesFetchedRef.current = true;
    setError('');

    apiRequest('/backend/getAllCity')
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawCity[] | { cities?: RawCity[] }>;
        const statusCode = res.Code ?? res.code;
        const cityList = getCityList(res);

        if ((statusCode === 200 || statusCode === 0) && cityList.length > 0) {
          setCities(normalizeCities(cityList));
        } else {
          setCities([]);
        }
      })
      .catch(error => setError(getApiErrorMessage(error, 'Failed to load cities.')));
  }, [session]);

  const fetchStreets = (cityId: string) => {
    setStreets([]);
    setAllSites([]);
    setSites([]);
    setBuildingOptions([]);
    setSelectedStreet('');
    setSelectedBuilding('');

    if (!cityId) {
      return;
    }

    apiRequest(`/backend/getStreetByCity/${cityId}`)
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawStreet[] | { streets?: RawStreet[] }>;
        const statusCode = res.Code ?? res.code;
        const streetList = getStreetList(res);

        if ((statusCode === 200 || statusCode === 0) && streetList.length > 0) {
          setStreets(normalizeStreets(streetList));
        } else {
          setStreets([]);
        }
      })
      .catch(error => setError(getApiErrorMessage(error, 'Failed to load streets.')));
  };

  const fetchSites = (streetId: string) => {
    setAllSites([]);
    setSites([]);
    setBuildingOptions([]);
    setSelectedBuilding('');

    if (!streetId) {
      return;
    }

    setLoading(true);
    setError('');

    apiRequest(`/backend/getSite/${streetId}`)
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawSite[] | { sites?: RawSite[] }>;
        const statusCode = res.Code ?? res.code;
        const siteList = getSiteList(res);

        if ((statusCode === 200 || statusCode === 0) && siteList.length > 0) {
          const normalizedSites = normalizeSites(siteList);
          setAllSites(normalizedSites);
          setSites(normalizedSites);
          const houseNumbers = [...new Set(normalizedSites.map(site => site.HouseNumber).filter(Boolean))] as string[];
          setBuildingOptions(houseNumbers.sort((a, b) => Number(a) - Number(b)));
        } else {
          setAllSites([]);
          setSites([]);
          setBuildingOptions([]);
        }
      })
      .catch(error => setError(getApiErrorMessage(error, 'Failed to load sites.')))
      .finally(() => setLoading(false));
  };

  const fetchSiteAssignments = async (siteId: number) => {
    setSiteAssignmentsPayload(null);
    setSiteAssignmentsLoading(true);
    setSiteAssignmentsError('');

    let fallbackMessage = 'Failed to load site assignments.';

    try {
      const { response, payload } = await apiRequest(`/backend/getAllAssignsSites?siteId=${siteId}`);

      if (isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) {
        setSiteAssignmentsPayload(payload);
        return;
      }

      fallbackMessage = getResponseMessage(payload) || fallbackMessage;

      setSiteAssignmentsError(fallbackMessage);
    } catch (requestError) {
      setSiteAssignmentsError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setSiteAssignmentsLoading(false);
    }
  };

  const onCityChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const cityId = event.target.value;
    setSelectedCity(cityId);
    fetchStreets(cityId);
  };

  const onStreetChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const streetId = event.target.value;
    setSelectedStreet(streetId);
    setSelectedStreetName(streets.find(street => String(street.Id) === streetId)?.Name ?? '');
    fetchSites(streetId);
  };

  const onBuildingChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const building = event.target.value;
    setSelectedBuilding(building);
    setSites(filterSitesByBuilding(allSites, building));
  };

  const onSearch = () => {
    if (!selectedStreet) {
      return;
    }

    const visibleSites = selectedBuilding ? filterSitesByBuilding(allSites, selectedBuilding) : sites;
    const fakeAvailabilitySite = visibleSites.length === 1 && visibleSites[0]?.Id === 1003
      ? visibleSites[0]
      : null;

    if (fakeAvailabilitySite) {
      setLoading(true);
      setError('');
      closeFeedbackModal();

      window.setTimeout(() => {
        setLoading(false);
        showAvailabilityModal();
      }, 2000);
      return;
    }

    setLoading(true);
    setError('');

    const path = selectedBuilding
      ? `/backend/getSite/${selectedStreet}?houseNum=${encodeURIComponent(selectedBuilding)}`
      : `/backend/getSite/${selectedStreet}`;

    apiRequest(path)
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawSite[] | { sites?: RawSite[] }>;
        const statusCode = res.Code ?? res.code;
        const siteList = getSiteList(res);

        if ((statusCode === 200 || statusCode === 0) && siteList.length > 0) {
          const normalizedSites = normalizeSites(siteList);
          setAllSites(normalizedSites);
          setSites(filterSitesByBuilding(normalizedSites, selectedBuilding));
        } else {
          setAllSites([]);
          setSites([]);
        }
      })
      .catch(error => setError(getApiErrorMessage(error, 'Search failed.')))
      .finally(() => setLoading(false));
  };

  const onLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const email = loginEmail.trim();

    if (!email || !loginPassword) {
      setAuthError('Enter both email and password.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      const { response, payload } = await apiRequest('/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password: loginPassword }),
      });

      if (!isRequestSuccess(response.status, payload)) {
        setAuthError(getResponseMessage(payload) || 'Invalid email or password.');
        return;
      }

      const nextSession = {
        email,
        name: getSessionName(payload, email),
      };

      setSession(nextSession);
    } catch (error) {
      setAuthError(getApiErrorMessage(error, 'Unable to reach the login service.'));
    } finally {
      setLoginPassword('');
      setAuthLoading(false);
    }
  };

  const onLogout = () => {
    const email = session?.email ?? '';
    setSession(null);
    setLoginEmail(email);
    setLoginPassword('');
    setAuthError('');
    resetDashboardState();
  };

  const onBackToDashboard = () => {
    setView('dashboard');
    setSelectedSiteInfo(null);
    setSiteDetailPayload(null);
    setSiteDetailLoading(false);
    setSiteDetailError('');
    setSiteAssignmentsPayload(null);
    setSiteAssignmentsLoading(false);
    setSiteAssignmentsError('');
    setSelectedEquipmentHost('');
    setSelectedEquipmentId('');
    setSelectedEquipmentKey('');
    setSelectedEquipmentConfig({ host: '', ip: '', mac: '' });
    setLoadedEquipmentConfig({ host: '', ip: '', mac: '' });
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    setCreateSiteCity('');
    setCreateSiteStreet('');
    setCreateSiteBuilding('');
    setCreateSiteType('');
    setCreateSiteComments('');
    setCreateSiteStreets([]);
    setCreateSiteError('');
    setCreateSiteLoading(false);
    setCreateSiteSaving(false);
    setPortMapHost('');
    setPortMapPort('');
    closeFindLinecodeModal();
    closeAvailabilityModal();
    closeEquipmentTypeModal();
    closeConnectOptionsModal();
    closeAssignSitesModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
  };

  const fetchCreateSiteCities = () => {
    setCreateSiteLoading(true);
    setCreateSiteError('');

    apiRequest('/backend/getAllCity')
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawCity[] | { cities?: RawCity[] }>;
        const statusCode = res.Code ?? res.code;
        const cityList = getCityList(res);

        if ((statusCode === 200 || statusCode === 0) && cityList.length > 0) {
          setCreateSiteCities(normalizeCities(cityList));
          return;
        }

        setCreateSiteCities([]);
        setCreateSiteError(getResponseMessage(payload) || 'No city list was returned.');
      })
      .catch(requestError => {
        setCreateSiteCities([]);
        setCreateSiteError(getApiErrorMessage(requestError, 'Failed to load city list.'));
      })
      .finally(() => setCreateSiteLoading(false));
  };

  const fetchCreateSiteStreets = (cityId: string) => {
    setCreateSiteStreet('');
    setCreateSiteBuilding('');
    setCreateSiteStreets([]);

    if (!cityId) {
      return;
    }

    setCreateSiteLoading(true);
    setCreateSiteError('');

    apiRequest(`/backend/getStreetByCity/${cityId}`)
      .then(({ payload }) => {
        const res = payload as ApiResponse<RawStreet[] | { streets?: RawStreet[] }>;
        const statusCode = res.Code ?? res.code;
        const streetList = getStreetList(res);

        if ((statusCode === 200 || statusCode === 0) && streetList.length > 0) {
          setCreateSiteStreets(normalizeStreets(streetList));
          return;
        }

        setCreateSiteStreets([]);
        setCreateSiteError(getResponseMessage(payload) || 'No street list was returned.');
      })
      .catch(requestError => {
        setCreateSiteStreets([]);
        setCreateSiteError(getApiErrorMessage(requestError, 'Failed to load streets.'));
      })
      .finally(() => setCreateSiteLoading(false));
  };

  const onOpenCreateSitePage = () => {
    setView('create-site');
    setSelectedSiteInfo(null);
    setSiteDetailPayload(null);
    setSiteDetailLoading(false);
    setSiteDetailError('');
    setEquipmentDetailPayload(null);
    setEquipmentDetailLoading(false);
    setEquipmentDetailError('');
    setSelectedEquipmentHost('');
    setSelectedEquipmentId('');
    setSelectedEquipmentKey('');
    setSelectedEquipmentConfig({ host: '', ip: '', mac: '' });
    setEquipmentDrafts({});
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    setCreateSiteCity('');
    setCreateSiteStreet('');
    setCreateSiteBuilding('');
    setCreateSiteType('');
    setCreateSiteComments('');
    setCreateSiteStreets([]);
    setCreateSiteError('');
    setCreateSiteSaving(false);
    closeFindLinecodeModal();
    closeAvailabilityModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    fetchCreateSiteCities();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onOpenFullStats = () => {
    setView('full-stats');
    closeFindEquipmentModal();
    closeFindLinecodeModal();
    closeAvailabilityModal();
    closeEquipmentTypeModal();
    closeConnectOptionsModal();
    closeAssignSitesModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onOpenPortMap = () => {
    setView('port-map');
    closeFindEquipmentModal();
    closeFindLinecodeModal();
    closeEquipmentTypeModal();
    closeConnectOptionsModal();
    closeAssignSitesModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onCreateSiteCityChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const cityId = event.target.value;
    setCreateSiteCity(cityId);
    fetchCreateSiteStreets(cityId);
  };

  const onCreateSiteStreetChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const streetId = event.target.value;
    setCreateSiteStreet(streetId);
    setCreateSiteBuilding('');
  };

  const onCreateSiteBuildingInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const onlyDigits = event.target.value.replace(/\D+/g, '');
    setCreateSiteBuilding(onlyDigits);
  };

  const onCreateSiteTypeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setCreateSiteType(event.target.value);
  };

  const onCreateSiteCommentsChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCreateSiteComments(event.target.value.slice(0, 200));
  };

  const onCreateSiteClick = async () => {
    const streetId = Number.parseInt(createSiteStreet, 10);
    const type = Number.parseInt(createSiteType, 10);
    const building = createSiteBuilding.trim();
    const comments = createSiteComments.trim();

    if (!Number.isInteger(streetId)) {
      const message = 'Street is required.';
      setCreateSiteError(message);
      showFeedbackModal('error', 'Create Site Failed', message);
      return;
    }

    if (!building) {
      const message = 'Building number is required.';
      setCreateSiteError(message);
      showFeedbackModal('error', 'Create Site Failed', message);
      return;
    }

    if (!Number.isInteger(type)) {
      const message = 'Type of site is required.';
      setCreateSiteError(message);
      showFeedbackModal('error', 'Create Site Failed', message);
      return;
    }

    setCreateSiteSaving(true);
    setCreateSiteError('');
    closeFeedbackModal();

    try {
      const query = new URLSearchParams({
        streetId: String(streetId),
        building,
        type: String(type),
        comments,
      });
      const { response, payload } = await apiRequest(`/backend/createSite?${query.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          streetId,
          building,
          type,
          comments,
        }),
      });

      if (!isRequestSuccess(response.status, payload)) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to create site.';
        setCreateSiteError(message);
        showFeedbackModal('error', 'Create Site Failed', message);
        return;
      }

      setCreateSiteBuilding('');
      setCreateSiteType('');
      setCreateSiteComments('');
      onBackToDashboard();
      showFeedbackModal('success', 'Site Created', 'The site was created successfully.');
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, 'Failed to create site.');
      setCreateSiteError(message);
      showFeedbackModal('error', 'Create Site Failed', message);
    } finally {
      setCreateSiteSaving(false);
    }
  };

  const onSidebarButtonClick = (button: string) => {
    setActiveBtn(button);

    if (button === 'CREATE SITE') {
      onOpenCreateSitePage();
      return;
    }
    if (button === 'FIND EQUIPMENT') {
      openFindEquipmentModal();
      return;
    }

    if (button === 'FIND LINECODE') {
      openFindLinecodeModal();
      return;
    }

    if (button === 'PORT MAP') {
      onOpenPortMap();
      return;
    }

    if (view === 'create-site') {
      setView('dashboard');
    }
  };
  const onFindEquipmentHostChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFindEquipmentModal(previous => ({
      ...previous,
      host: event.target.value,
      error: '',
    }));
  };

  const onFindEquipmentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const hostToFind = findEquipmentModal.host.trim();

    if (!hostToFind) {
      setFindEquipmentModal(previous => ({
        ...previous,
        error: 'Enter an equipment host name.',
      }));
      return;
    }

    setFindEquipmentModal(previous => ({
      ...previous,
      error: '',
      isLoading: true,
    }));

    try {
      const { response, payload } = await apiRequest(`/backend/foundEquipment/${encodeURIComponent(hostToFind)}`);
      const foundEquipmentRow = normalizeFoundEquipmentRow(payload);

      if ((isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) && foundEquipmentRow) {
        closeFindEquipmentModal();
        await onOpenEquipmentHost(foundEquipmentRow);
        return;
      }

      const message = getResponseReason(payload) || getResponseMessage(payload) || `Equipment \"${hostToFind}\" was not found.`;
      setFindEquipmentModal(previous => ({
        ...previous,
        error: message,
      }));
    } catch (error) {
      setFindEquipmentModal(previous => ({
        ...previous,
        error: getApiErrorMessage(error, `Failed to find equipment \"${hostToFind}\".`),
      }));
    } finally {
      setFindEquipmentModal(previous => ({
        ...previous,
        isLoading: false,
      }));
    }
  };

  const onFindLinecodeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFindLinecodeModal(previous => ({
      ...previous,
      linecode: event.target.value,
      error: '',
    }));
  };

  const onFindLinecodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const linecodeToFind = findLinecodeModal.linecode.trim();

    if (!linecodeToFind) {
      setFindLinecodeModal(previous => ({
        ...previous,
        error: 'Enter a linecode.',
      }));
      return;
    }

    if (!/^\d+$/.test(linecodeToFind)) {
      setFindLinecodeModal(previous => ({
        ...previous,
        error: 'Linecode must be a number.',
      }));
      return;
    }

    setFindLinecodeModal(previous => ({
      ...previous,
      error: '',
      isLoading: true,
    }));

    try {
      const { response, payload } = await apiRequest(`/backend/foundLineCode/${encodeURIComponent(linecodeToFind)}`);
      const foundSite = normalizeFoundSite(payload);

      if ((isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) && foundSite) {
        closeFindLinecodeModal();
        await onOpenSiteDetails(foundSite);
        return;
      }

      const message = getResponseReason(payload) || getResponseMessage(payload) || `Linecode "${linecodeToFind}" was not found.`;
      setFindLinecodeModal(previous => ({
        ...previous,
        error: message,
      }));
    } catch (error) {
      setFindLinecodeModal(previous => ({
        ...previous,
        error: getApiErrorMessage(error, `Failed to find linecode "${linecodeToFind}".`),
      }));
    } finally {
      setFindLinecodeModal(previous => ({
        ...previous,
        isLoading: false,
      }));
    }
  };

  const reloadCurrentEquipmentDetails = async (row: Record<string, string>) => {
    const fallbackConfig = {
      host: toEditableEquipmentValue(getEquipmentRowValue(row, 'host')),
      ip: toEditableEquipmentValue(getEquipmentRowValue(row, 'ip')),
      mac: toEditableEquipmentValue(getEquipmentRowValue(row, 'mac')),
    };
    const equipmentId = Number.parseInt(getEquipmentRowId(row), 10);

    if (!Number.isInteger(equipmentId)) {
      setEquipmentDetailError('Equipment id is missing, so equipment data could not be loaded.');
      return;
    }

    setEquipmentDetailPayload(null);
    setEquipmentDetailError('');
    setEquipmentDetailLoading(true);

    try {
      const { response, payload } = await apiRequest(`/backend/getEquipment/${equipmentId}`);

      if (!isRequestSuccess(response.status, payload) && getStatusCode(payload) !== 0) {
        setEquipmentDetailError(getResponseMessage(payload) || 'Failed to load equipment information.');
        return;
      }

      setEquipmentDetailPayload(payload);
      const resolvedConfig = extractEquipmentConfig(payload, fallbackConfig);
      setSelectedEquipmentConfig(resolvedConfig);
      setLoadedEquipmentConfig(resolvedConfig);
      setSelectedEquipmentHost(resolvedConfig.host);
    } catch (error) {
      setEquipmentDetailError(getApiErrorMessage(error, 'Failed to load equipment information.'));
    } finally {
      setEquipmentDetailLoading(false);
    }
  };

  const onOpenEquipmentHost = async (row: Record<string, string>) => {
    const nextConfig = {
      host: toEditableEquipmentValue(getEquipmentRowValue(row, 'host')),
      ip: toEditableEquipmentValue(getEquipmentRowValue(row, 'ip')),
      mac: toEditableEquipmentValue(getEquipmentRowValue(row, 'mac')),
    };
    const nextEquipmentId = getEquipmentRowId(row);

    setSelectedEquipmentId(nextEquipmentId);
    setSelectedEquipmentKey(getEquipmentRowKey(row));
    setSelectedEquipmentConfig(nextConfig);
    setLoadedEquipmentConfig(nextConfig);
    setSelectedEquipmentHost(nextConfig.host);
    setEquipmentDetailPayload(null);
    setEquipmentDetailError('');
    setEquipmentDetailLoading(true);
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    closeConnectOptionsModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    setView('equipment-host-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const equipmentId = Number.parseInt(nextEquipmentId, 10);

    if (!Number.isInteger(equipmentId)) {
      setEquipmentDetailLoading(false);
      setEquipmentDetailError('Equipment id is missing, so equipment data could not be loaded.');
      return;
    }

    await reloadCurrentEquipmentDetails(row);
  };

  const onBackToSiteDetail = async () => {
    const currentSite = selectedSiteInfo;

    setEquipmentDetailPayload(null);
    setEquipmentDetailLoading(false);
    setEquipmentDetailError('');
    setSelectedEquipmentId('');
    setSelectedEquipmentKey('');
    setSelectedEquipmentConfig({ host: '', ip: '', mac: '' });
    setLoadedEquipmentConfig({ host: '', ip: '', mac: '' });
    setSelectedEquipmentHost('');
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    closeConnectOptionsModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();

    if (currentSite) {
      await onOpenSiteDetails(currentSite);
      return;
    }

    onBackToDashboard();
  };

  const onEquipmentConfigChange = (field: keyof EquipmentConfigForm, value: string) => {
    setSelectedEquipmentConfig(previous => ({
      ...previous,
      [field]: value,
    }));

    if (field === 'host') {
      setSelectedEquipmentHost(value);
    }

    setEquipmentConfigStatus('');
  };

  const onSaveEquipmentConfiguration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedEquipmentKey) {
      const message = 'No equipment row is selected yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Configuration Failed', message);
      return;
    }

    const equipmentId = Number.parseInt(selectedEquipmentId, 10);

    if (!Number.isInteger(equipmentId)) {
      const message = 'Equipment id is missing, so the configuration cannot be updated yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Configuration Failed', message);
      return;
    }

    const nextConfig = {
      host: selectedEquipmentConfig.host.trim(),
      ip: selectedEquipmentConfig.ip.trim(),
      mac: normalizeMacAddress(selectedEquipmentConfig.mac.trim()),
    };

    if (nextConfig.ip && !isValidIpv4Address(nextConfig.ip)) {
      const message = 'IP must be a valid IPv4 address, for example 192.168.1.10.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Invalid IP Address', message);
      return;
    }

    if (nextConfig.mac && !isValidMacAddress(nextConfig.mac)) {
      const message = 'MAC must use 12 hexadecimal characters in colon-separated format, for example 00:1A:2B:3C:4D:5E.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Invalid MAC Address', message);
      return;
    }

    setEquipmentConfigSaving(true);
    setEquipmentConfigStatus('Saving configuration...');
    closeFeedbackModal();

    try {
      const query = new URLSearchParams({
        id: String(equipmentId),
        host: nextConfig.host,
        ip: nextConfig.ip,
        mac: nextConfig.mac,
      });
      const { response, payload } = await apiRequest(`/backend/updateEquipment?${query.toString()}`, {
        method: 'POST',
      });

      if (!isRequestSuccess(response.status, payload)) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to update equipment configuration.';
        setEquipmentConfigStatus(message);
        showFeedbackModal('error', 'Configuration Failed', message);
        return;
      }

      setSelectedEquipmentConfig(nextConfig);
      setLoadedEquipmentConfig(nextConfig);
      setSelectedEquipmentHost(nextConfig.host);
      setEquipmentDrafts(previous => ({
        ...previous,
        [selectedEquipmentKey]: nextConfig,
      }));
      setEquipmentConfigStatus('Configuration saved.');
      showFeedbackModal('success', 'Configuration Saved', 'Configuration of the equipment has been successful.');
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to update equipment configuration.');
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Configuration Failed', message);
    } finally {
      setEquipmentConfigSaving(false);
    }
  };

  const onActivateEquipment = async () => {
    if (!selectedEquipmentKey) {
      const message = 'No equipment row is selected yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
      return;
    }

    const equipmentId = Number.parseInt(selectedEquipmentId, 10);

    if (!Number.isInteger(equipmentId)) {
      const message = 'Equipment id is missing, so the equipment cannot be activated yet.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
      return;
    }

    const nextConfig = {
      host: selectedEquipmentConfig.host.trim(),
      ip: selectedEquipmentConfig.ip.trim(),
      mac: normalizeMacAddress(selectedEquipmentConfig.mac.trim()),
    };

    if (!nextConfig.ip || !isValidIpv4Address(nextConfig.ip)) {
      const message = 'A valid IPv4 address is required before the equipment can be activated.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
      return;
    }

    if (!nextConfig.mac || !isValidMacAddress(nextConfig.mac)) {
      const message = 'A valid MAC address is required before the equipment can be activated.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
      return;
    }

    if (!hasUpLinkedPort) {
      const message = 'At least one UP port with Linked status is required before the equipment can be activated.';
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
      return;
    }

    setEquipmentConfigSaving(true);
    setEquipmentConfigStatus('Activating equipment...');
    closeFeedbackModal();

    try {
      const query = new URLSearchParams({
        id: String(equipmentId),
        host: nextConfig.host,
        ip: nextConfig.ip,
        mac: nextConfig.mac,
      });
      const { response, payload } = await apiRequest(`/backend/activeEquipment?${query.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: equipmentId,
          host: nextConfig.host,
          ip: nextConfig.ip,
          mac: nextConfig.mac,
        }),
      });

      if (!isRequestSuccess(response.status, payload)) {
        const message = getResponseReason(payload) || getResponseMessage(payload) || 'Failed to activate equipment.';
        setEquipmentConfigStatus(message);
        showFeedbackModal('error', 'Activation Failed', message);
        return;
      }

      setSelectedEquipmentConfig(nextConfig);
      setLoadedEquipmentConfig(nextConfig);
      setSelectedEquipmentHost(nextConfig.host);
      setEquipmentDrafts(previous => ({
        ...previous,
        [selectedEquipmentKey]: nextConfig,
      }));
      setEquipmentConfigStatus('Equipment activated.');
      showFeedbackModal('success', 'Equipment Activated', 'The equipment was activated successfully.');
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to activate equipment.');
      setEquipmentConfigStatus(message);
      showFeedbackModal('error', 'Activation Failed', message);
    } finally {
      setEquipmentConfigSaving(false);
    }
  };

  const onDashboardHomeClick = () => {
    onBackToDashboard();
    setStreets([]);
    setAllSites([]);
    setSites([]);
    setBuildingOptions([]);
    setSelectedCity('');
    setSelectedStreet('');
    setSelectedBuilding('');
    setError('');
    setLoading(false);
    setActiveBtn(sidebarButtons[0]);
    closeAvailabilityModal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onActivateSite = () => {
    showFeedbackModal('error', 'Site Activation Unavailable', 'Site activation is not connected to a backend endpoint yet.');
  };

  const onOpenSiteDetails = async (site: Site) => {
    const candidatePaths = [
      `/backend/getSiteFullInfo/${site.Id}`,
      `/backend/getSiteFullInfo?siteId=${site.Id}`,
    ];

    setView('site-detail');
    setSelectedSiteInfo(site);
    setSelectedStreetName(streets.find(street => String(street.Id) === selectedStreet)?.Name ?? selectedStreetName);
    setSiteDetailPayload(null);
    setSiteDetailError('');
    setSiteDetailLoading(true);
    setSiteAssignmentsPayload(null);
    setSiteAssignmentsLoading(false);
    setSiteAssignmentsError('');
    setEquipmentDetailPayload(null);
    setEquipmentDetailLoading(false);
    setEquipmentDetailError('');
    setSelectedEquipmentHost('');
    setSelectedEquipmentId('');
    setSelectedEquipmentKey('');
    setSelectedEquipmentConfig({ host: '', ip: '', mac: '' });
    setEquipmentDrafts({});
    setEquipmentConfigStatus('');
    setEquipmentConfigSaving(false);
    closeFindEquipmentModal();
    closeFindLinecodeModal();
    closeAvailabilityModal();
    closeEquipmentTypeModal();
    closeConnectOptionsModal();
    closeAssignSitesModal();
    closeFeedbackModal();
    closeDeleteConfirmModal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void fetchSiteAssignments(site.Id);

    let fallbackMessage = 'Failed to load site information.';

    try {
      for (const path of candidatePaths) {
        const { response, payload } = await apiRequest(path);

        if (isRequestSuccess(response.status, payload) || getStatusCode(payload) === 0) {
          setSiteDetailPayload(payload);
          return;
        }

        fallbackMessage = getResponseMessage(payload) || fallbackMessage;
      }

      setSiteDetailError(fallbackMessage);
    } catch (requestError) {
      setSiteDetailError(getApiErrorMessage(requestError, fallbackMessage));
    } finally {
      setSiteDetailLoading(false);
    }
  };

  if (!session) {
    return (
      <div className="app-shell login-shell">
        <section className="login-page">
          <div className="login-background login-background--left" aria-hidden="true" />
          <div className="login-background login-background--right" aria-hidden="true" />

          <div className="brand-side">
            <div className="brand-chip">Partner <span>Fiber</span></div>
            <p className="brand-desc">
              Secure internal platform for fiber infrastructure, equipment visibility, and availability control.
            </p>
            <img className="brand-visual" src={loginVisual} alt="Partner Fiber network operations illustration" />
          </div>

          <form className="login-card" onSubmit={onLogin}>
            <div className="login-logo">P</div>
            <h1 className="login-title">Partner Fiber</h1>
            <p className="login-subtitle">Secure Infrastructure System</p>

            <label className="sr-only" htmlFor="login-email">Email</label>
            <input
              id="login-email"
              className="input"
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={loginEmail}
              onChange={event => setLoginEmail(event.target.value)}
            />

            <label className="sr-only" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              placeholder="Password"
              autoComplete="current-password"
              value={loginPassword}
              onChange={event => setLoginPassword(event.target.value)}
            />

            {authError && <div className="error-banner auth-error">{authError}</div>}

            <button className="btn" type="submit" disabled={authLoading}>
              {authLoading ? 'Signing In...' : 'Login'}
            </button>

            <div className="secure-note">Secure internal access protected by Partner Fiber authentication.</div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell dashboard-page">
      <header className="header">
        <button className="header-brand" type="button" onClick={onDashboardHomeClick} aria-label="Go to dashboard home">
          <span className="brand-partner">Partner&nbsp;</span>
          <span className="brand-fiber">Fiber</span>
        </button>

        <div className="header-right">
          <span className="top-user top-user--compact">{session.name}</span>
          <button className="ghost-btn" type="button" onClick={onLogout}>Logout</button>
        </div>
      </header>

      <aside className="sidebar">
        <nav className="sidebar-nav">
          {visibleSidebarButtons.map((button, index) => (
            <button
              key={`${button}-${index}`}
              className={`nav-btn${activeBtn === sidebarButtons[index] ? ' nav-btn--active' : ''}`}
              onClick={() => onSidebarButtonClick(sidebarButtons[index])}
            >
              {button}
            </button>
          ))}
        </nav>

        <div className="support-box">
          Technical Support
          <strong>*9999</strong>
        </div>
      </aside>

      <main className="content">
        <div className="topbar">
          <div className="topbar-left">
            <div className="top-chip">{topbarTitle}</div>
            <div className="top-chip top-chip--subtle">{topbarSubtitle}</div>
          </div>
          {view === 'dashboard' && <button className="ghost-btn" type="button" onClick={onOpenFullStats}>Full Stats</button>}
        </div>

        {view === 'site-detail' ? (
          <>
            <section className="detail-hero panel">
              <div className="detail-hero__copy">
                <div className="detail-kicker">Information About Site</div>
                <h2 className="panel-title detail-hero__title">{detailHeading}</h2>
                <p className="detail-hero__subtitle">
                  {siteComments || 'Review parent site data and the full equipment list without leaving the Partner Fiber dashboard.'}
                </p>
              </div>

              <div className="panel-actions">
                <button className="site-detail-action-btn" type="button" onClick={onBackToDashboard}>
                  Back to Dashboard
                </button>
                {isBuildingSite && (
                  <button className="site-detail-action-btn" type="button" onClick={onActivateSite} disabled={!canActivateSite}>
                    Activate Site
                  </button>
                )}
              </div>

            </section>

            {siteDetailError && <div className="error-banner">{siteDetailError}</div>}

            <section className="panel detail-panel">
              <div className="panel-header-row">
                <h3 className="detail-section-title">Site Info</h3>
              </div>

              {siteDetailLoading ? (
                <div className="detail-empty">Loading site information...</div>
              ) : detailSections[0]?.entries.length ? (
                <div className="detail-grid">
                  {detailSections[0].entries.map(entry => (
                    <div key={entry.label} className="detail-item">
                      <span className="detail-item__label">{entry.label}</span>
                      <strong className="detail-item__value">{entry.value}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="detail-empty">No site information was returned.</div>
              )}
            </section>

            {detailSections.slice(1).map(section => (
              <section key={section.title} className="panel detail-panel">
                <div className="panel-header-row">
                  <h3 className="detail-section-title">{section.title}</h3>
                </div>

                <div className="detail-grid">
                  {section.entries.map(entry => (
                    <div key={`${section.title}-${entry.label}`} className="detail-item">
                      <span className="detail-item__label">{entry.label}</span>
                      <strong className="detail-item__value">{entry.value}</strong>
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <section className="panel detail-panel detail-panel--table">
              <div className="panel-header-row">
                <h3 className="detail-section-title">Table of Equipments</h3>
                <div className="panel-actions">
                  {equipmentRows.length > 0 && <span className="badge">{equipmentRows.length} rows</span>}
                  <button className="table-action-btn" type="button" onClick={() => void openEquipmentTypeModal()}>
                    Add Equipment
                  </button>
                </div>
              </div>

              {siteDetailLoading ? (
                <div className="detail-empty">Loading equipment data...</div>
              ) : equipmentRows.length > 0 ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {equipmentColumns.map(column => (
                          <th key={column}>{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {equipmentRows.map((row, index) => (
                        <tr key={`${selectedSiteInfo?.Id ?? 'site'}-${index}`}>
                          {equipmentColumns.map(column => (
                            <td key={`${column}-${index}`}>
                              {normalizeKeyName(column) === 'host' && row[column] && row[column] !== '-' ? (
                                <button
                                  className="table-link-btn"
                                  type="button"
                                  onClick={() => onOpenEquipmentHost(row)}
                                >
                                  {row[column]}
                                </button>
                              ) : (
                                row[column] ?? '-'
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="detail-empty">No equipment data was returned for this site.</div>
              )}
            </section>

            {selectedSiteInfo?.Type !== '1' && (
              <section className="panel detail-panel detail-panel--table">
                <div className="panel-header-row">
                  <h3 className="detail-section-title">Table of Site Assignments</h3>
                  <div className="panel-actions">
                    {assignedSiteRows.length > 0 && <span className="badge">{assignedSiteRows.length} rows</span>}
                    {(selectedSiteInfo?.Type === '2' || selectedSiteInfo?.Type === '3') && (
                      <button className="table-action-btn" type="button" onClick={() => void fetchAssignableSites()}>
                        Assign to this site
                      </button>
                    )}
                  </div>
                </div>

                {siteAssignmentsError && <div className="error-banner">{siteAssignmentsError}</div>}

                {siteAssignmentsLoading ? (
                  <div className="detail-empty">Loading assignments...</div>
                ) : assignedSiteRows.length > 0 ? (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          {assignedSiteColumns.map(column => (
                            <th key={column}>{column}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {assignedSiteRows.map((row, index) => (
                          <tr key={`${selectedSiteInfo?.Id ?? 'site'}-assignment-${index}`}>
                            {assignedSiteColumns.map(column => (
                              <td key={`${column}-assignment-${index}`}>{formatAssignmentCell(column, row[column] ?? '-')}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="detail-empty">No assignments were returned for this site.</div>
                )}
              </section>
            )}
          </>
        ) : view === 'equipment-host-detail' ? (
          <>
            <section className="detail-hero panel">
              <div className="detail-hero__copy">
                <div className="detail-kicker">Equipment Host</div>
                <h2 className="panel-title detail-hero__title">{selectedEquipmentConfig.host || selectedEquipmentHost || 'Host details'}</h2>
                <p className="detail-hero__subtitle">
                  Review and edit the current equipment configuration values for this host. Changes are kept locally on the page until a backend save endpoint is added.
                </p>
              </div>

              <div className="panel-actions">
                <button className="ghost-btn" type="button" onClick={onBackToSiteDetail}>Back to Site Details</button>
              </div>
            </section>

            <section className="panel detail-panel">
              <div className="panel-header-row">
                <h3 className="detail-section-title">Configuration</h3>
                {equipmentConfigStatus && <span className="badge">{equipmentConfigStatus}</span>}
              </div>

              {equipmentDetailError && <div className="error-banner">{equipmentDetailError}</div>}

              <form className="equipment-config-form" onSubmit={onSaveEquipmentConfiguration}>
                <div className="equipment-config-grid">
                  <label className="filter-field">
                    <span>Mac</span>
                    <input
                      className="input equipment-config-input"
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      spellCheck={false}
                      pattern="([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}"
                      title="MAC address format: 00:1A:2B:3C:4D:5E"
                      value={selectedEquipmentConfig.mac}
                      disabled={equipmentDetailLoading}
                      onChange={event => onEquipmentConfigChange('mac', event.target.value)}
                      placeholder="Enter MAC address"
                    />
                  </label>

                  <label className="filter-field">
                    <span>IP</span>
                    <input
                      className="input equipment-config-input"
                      type="text"
                      inputMode="decimal"
                      spellCheck={false}
                      pattern="^(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})(?:\.(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})){3}$"
                      title="IPv4 format: 192.168.1.10"
                      value={selectedEquipmentConfig.ip}
                      disabled={equipmentDetailLoading}
                      onChange={event => onEquipmentConfigChange('ip', event.target.value)}
                      placeholder="Enter IP address"
                    />
                  </label>

                  <label className="filter-field">
                    <span>Host</span>
                    <input
                      className="input equipment-config-input"
                      type="text"
                      value={selectedEquipmentConfig.host}
                      disabled={equipmentDetailLoading}
                      onChange={event => onEquipmentConfigChange('host', event.target.value)}
                      placeholder="Enter host"
                    />
                  </label>
                </div>

                <div className="panel-actions equipment-config-actions">
                  <button
                    className="btn-primary"
                    type="submit"
                    disabled={isSaveConfigurationDisabled}
                  >
                    {equipmentDetailLoading ? 'Loading Equipment...' : equipmentConfigSaving ? 'Saving...' : 'Save Configuration'}
                  </button>
                  <button className="btn-primary" type="button" onClick={onActivateEquipment} disabled={equipmentConfigSaving || equipmentDetailLoading || !canActivateEquipment}>
                    {equipmentConfigSaving ? 'Activating...' : 'Activate Equipment'}
                  </button>
                  <button className="btn-primary" type="button" onClick={() => void onOpenConnectOptions()} disabled={!canOpenConnectOptions}>
                    Connect to Network
                  </button>
                  <button className="app-button-danger" type="button" onClick={openDeleteConfirmModal} disabled={equipmentConfigSaving || equipmentDetailLoading || !selectedEquipmentKey}>
                    Delete Equipment
                  </button>
                </div>
              </form>
            </section>

            <section className="panel detail-panel detail-panel--table">
              <div className="panel-header-row">
                <h3 className="detail-section-title">Table of Ports</h3>
                {portRows.length > 0 && <span className="badge">{portRows.length} rows</span>}
              </div>

              {equipmentDetailLoading ? (
                <div className="detail-empty">Loading port data...</div>
              ) : portRows.length > 0 ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {portColumns.map(column => (
                          <th key={column}>{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {portRows.map((row, index) => (
                        <tr key={`${selectedEquipmentKey || 'equipment'}-port-${index}`}>
                          {portColumns.map(column => (
                            <td key={`${column}-port-${index}`}>{row[column] ?? '-'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="detail-empty">No port data was returned for this equipment.</div>
              )}
            </section>
          </>
        ) : view === 'create-site' ? (
          <>
            <section className="detail-hero panel">
              <div className="detail-hero__copy">
                <div className="detail-kicker">Create Site</div>
                <h2 className="panel-title detail-hero__title">New Site Setup</h2>
                <p className="detail-hero__subtitle">
                  Choose city, street, building number, and type of city.
                </p>
              </div>

              <div className="panel-actions">
                <button className="ghost-btn" type="button" onClick={onBackToDashboard}>Back to Dashboard</button>
              </div>
            </section>

            {createSiteError && <div className="error-banner">{createSiteError}</div>}

            <section className="panel filter-bar">
              <h2 className="panel-title">Create Site Form</h2>

              <div className="filter-row create-site-filter-row">
                <div className="filter-field">
                  <label htmlFor="create-site-city">City</label>
                  <select id="create-site-city" value={createSiteCity} onChange={onCreateSiteCityChange} disabled={createSiteLoading && !createSiteCities.length}>
                    <option value="">{createSiteCities.length ? 'Select City' : createSiteLoading ? 'Loading...' : 'Select City'}</option>
                    {createSiteCities.map(city => (
                      <option key={city.CityId} value={city.CityId}>
                        {city.CityName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field">
                  <label htmlFor="create-site-street">Street</label>
                  <select id="create-site-street" value={createSiteStreet} onChange={onCreateSiteStreetChange} disabled={!createSiteStreets.length}>
                    <option value="">{createSiteStreets.length ? 'Select Street' : '-'}</option>
                    {createSiteStreets.map(street => (
                      <option key={street.Id} value={street.Id}>
                        {street.Name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field create-site-building-field">
                  <label htmlFor="create-site-building">Building Number</label>
                  <input
                    id="create-site-building"
                    className="input create-site-building-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder={createSiteStreet ? 'Enter building number' : 'Choose street first'}
                    value={createSiteBuilding}
                    onChange={onCreateSiteBuildingInputChange}
                    disabled={!createSiteStreet}
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="create-site-type">Type Of Site</label>
                  <select id="create-site-type" value={createSiteType} onChange={onCreateSiteTypeChange}>
                    <option value="">Select Type</option>
                    {createSiteTypeOptions.map(typeOption => (
                      <option key={typeOption.value} value={typeOption.value}>
                        {typeOption.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field create-site-comments-field">
                  <label htmlFor="create-site-comments">Comments</label>
                  <textarea
                    id="create-site-comments"
                    className="input create-site-comments-input"
                    rows={4}
                    maxLength={200}
                    value={createSiteComments}
                    onChange={onCreateSiteCommentsChange}
                    placeholder="Write comments (max 200 letters)"
                  />
                  <span className="create-site-comments-counter">{createSiteComments.length}/200</span>
                </div>
              </div>

              <div className="panel-actions equipment-config-actions">
                <button className="btn-primary" type="button" onClick={onCreateSiteClick} disabled={isCreateSiteButtonDisabled}>
                  {createSiteSaving ? 'Creating...' : 'Create Site'}
                </button>
              </div>
            </section>
          </>
        ) : view === 'full-stats' ? (
          <>
            <section className="panel full-stats-hero">
              <div>
                <div className="detail-kicker">Network Snapshot</div>
                <h2 className="panel-title full-stats-hero__title">Full Statistics Overview</h2>
                <p className="full-stats-hero__copy">
                  Demo analytics view with placeholder operational data, growth curves, and zone performance graphs.
                </p>
              </div>

              <div className="panel-actions">
                <button className="ghost-btn" type="button" onClick={onBackToDashboard}>Back to Dashboard</button>
              </div>
            </section>

            <section className="full-stats-grid" aria-label="Full statistics overview">
              {dashboardStats.map(stat => (
                <div key={`full-${stat.id}`} className="stat-card panel full-stats-card">
                  <div className={`stat-icon${stat.icon.length > 1 ? ' stat-icon--wide' : ''}`}>{stat.icon}</div>
                  <div className="stat-copy">
                    <strong className="stat-value">{stat.value}</strong>
                    <span className="stat-label">{stat.label}</span>
                  </div>
                </div>
              ))}
            </section>

            <section className="full-stats-layout">
              <article className="panel full-stats-panel full-stats-panel--fullwidth full-stats-panel--growth">
                <div className="panel-header-row">
                  <h3 className="panel-title">Customer Growth</h3>
                  <span className="badge">Live mock</span>
                </div>
                <div className="trend-chart">
                  <svg className="trend-chart__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Customer growth graph">
                    <defs>
                      <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgba(68, 242, 255, 0.45)" />
                        <stop offset="100%" stopColor="rgba(68, 242, 255, 0)" />
                      </linearGradient>
                    </defs>
                    <path d={`M 0 100 L ${statsTrendPoints} L 100 100 Z`} fill="url(#trendFill)" />
                    <polyline className="trend-chart__line" points={statsTrendPoints} />
                  </svg>
                  <div className="trend-chart__labels">
                    {statsTrendLabels.map(label => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                </div>
              </article>

              <article className="panel full-stats-panel full-stats-panel--biggest-sites">
                <div className="panel-header-row">
                  <h3 className="panel-title">Biggest Sites</h3>
                  <span className="badge">3 main sites</span>
                </div>
                <div className="site-status-list">
                  {statsBiggestSites.map(site => (
                    <div key={site.label} className="site-status-card">
                      <div className="site-status-card__meta">
                        <div>
                          <strong className="site-status-card__title">{site.label}</strong>
                          <div className="site-status-card__note">{site.note}</div>
                        </div>
                        <div className={`site-status-pill ${site.connected ? 'site-status-pill--up' : 'site-status-pill--down'}`}>
                          <span className="site-status-pill__light" aria-hidden="true" />
                          {site.connected ? 'Connected' : 'Disconnected'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              <article className="panel full-stats-panel full-stats-panel--mix">
                <div className="panel-header-row">
                  <h3 className="panel-title">Equipment Mix</h3>
                  <span className="badge">Distribution</span>
                </div>
                <div className="mix-chart">
                  {statsMixData.map(item => (
                    <div key={item.label} className="mix-chart__row">
                      <span className="mix-chart__label">{item.label}</span>
                      <div className="mix-chart__bar-wrap">
                        <div className="mix-chart__bar" style={{ height: `${item.value * 2.4}px` }} />
                      </div>
                      <strong className="mix-chart__value">{item.value}%</strong>
                    </div>
                  ))}
                </div>
              </article>

              <article className="panel full-stats-panel full-stats-panel--operations">
                <div className="panel-header-row">
                  <h3 className="panel-title">Operations Feed</h3>
                  <span className="badge">Live mock</span>
                </div>
                <div className="activity-feed">
                  {statsActivityFeed.map(item => (
                    <div key={item.title} className="activity-feed__item">
                      <span className="activity-feed__title">{item.title}</span>
                      <strong className="activity-feed__value">{item.value}</strong>
                    </div>
                  ))}
                </div>
              </article>

              <article className="panel full-stats-panel full-stats-panel--traffic">
                <div className="panel-header-row">
                  <h3 className="panel-title">Tel Aviv Router Traffic</h3>
                  <span className="badge">Simulated traffic</span>
                </div>
                <div className="traffic-chart">
                  <div className="traffic-chart__summary">
                    <div className="traffic-chart__summary-copy">
                      <span className="traffic-chart__summary-label">Main router outbound traffic</span>
                      <span className="traffic-chart__updated-at">Last updated {telAvivTrafficUpdatedLabel}</span>
                    </div>
                    <strong className="traffic-chart__summary-value">{telAvivTrafficPeak} Gbps peak</strong>
                  </div>
                  <svg className="traffic-chart__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Tel Aviv traffic graph">
                    <defs>
                      <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgba(98, 240, 165, 0.36)" />
                        <stop offset="100%" stopColor="rgba(98, 240, 165, 0)" />
                      </linearGradient>
                    </defs>
                    <path className="traffic-chart__fill" d={`M 0 100 L ${telAvivTrafficPoints} L 100 100 Z`} fill="url(#trafficFill)" />
                    <polyline className="traffic-chart__line" points={telAvivTrafficPoints} />
                  </svg>
                  <div className="traffic-chart__labels">
                    {telAvivTrafficLabels.map(label => (
                      <span key={label}>{label}:00</span>
                    ))}
                  </div>
                </div>
              </article>
            </section>
          </>
        ) : view === 'port-map' ? (
          <>
            <section className="detail-hero panel">
              <div className="detail-hero__copy">
                <div className="detail-kicker">Port Map</div>
                <h2 className="panel-title detail-hero__title">Connection Map Lookup</h2>
                <p className="detail-hero__subtitle">
                  Enter a host and port. Supported local lookup renders the map directly without calling the server.
                </p>
              </div>

              <div className="panel-actions">
                <button className="ghost-btn" type="button" onClick={onBackToDashboard}>Back to Dashboard</button>
              </div>
            </section>

            <section className="panel filter-bar">
              <h2 className="panel-title">Port Map Request</h2>

              <div className="filter-row">
                <div className="filter-field">
                  <label htmlFor="port-map-host">Host</label>
                  <input
                    id="port-map-host"
                    className="input"
                    type="text"
                    value={portMapHost}
                    onChange={onPortMapHostChange}
                    placeholder="Enter host"
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="port-map-port">Port</label>
                  <input
                    id="port-map-port"
                    className="input"
                    type="text"
                    value={portMapPort}
                    onChange={onPortMapPortChange}
                    placeholder="Enter port"
                  />
                </div>
              </div>
            </section>

            <section className="panel detail-panel">
              <div className="panel-header-row">
                <h3 className="detail-section-title">Connection Map</h3>
                <span className="badge">Local Render</span>
              </div>

              {portMapLoading ? (
                <div className="detail-empty">
                  Loading connection map for host {portMapHost.trim() || '-'} and port {portMapPort.trim() || '-'}...
                </div>
              ) : portMapTrace ? (
                <div className="pm-wrap">
                  <svg
                    className="pm-svg"
                    viewBox="0 0 1100 420"
                    aria-label="Port connection topology"
                  >
                    <defs>
                      <marker id="pm-arr-b" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                        <polygon points="0 0, 8 3, 0 6" fill="rgba(68,242,255,0.9)" />
                      </marker>
                      <marker id="pm-arr-g" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                        <polygon points="0 0, 8 3, 0 6" fill="rgba(98,240,165,0.9)" />
                      </marker>
                    </defs>

                    {/* glow halos behind backbone */}
                    <line x1="848" y1="210" x2="752" y2="210" stroke="rgba(68,242,255,0.12)" strokeWidth="18" strokeLinecap="round" />
                    <line x1="538" y1="210" x2="432" y2="210" stroke="rgba(68,242,255,0.12)" strokeWidth="18" strokeLinecap="round" />

                    {/* backbone connecting lines with animated dashes */}
                    <line x1="848" y1="210" x2="752" y2="210" className="pm-backbone" markerEnd="url(#pm-arr-b)" />
                    <line x1="538" y1="210" x2="432" y2="210" className="pm-backbone" markerEnd="url(#pm-arr-b)" />

                    {/* linecode labels */}
                    <text x="800" y="198" textAnchor="middle" className="pm-edge-label">linecode {portMapTrace.sourceLineCode}</text>
                    <text x="485" y="198" textAnchor="middle" className="pm-edge-label">linecode {portMapTrace.middleLineCode}</text>

                    {/* fan-out trunk from SP left edge */}
                    <line x1="228" y1="210" x2="207" y2="210" className="pm-fanline" />
                    {portMapTrace.terminalLines.length > 1 ? (
                      <line x1="207" y1="80" x2="207" y2="340" className="pm-fanline" />
                    ) : null}
                    {portMapTrace.terminalLines.map((line, i) => {
                      const n = portMapTrace.terminalLines.length;
                      const yc = n === 1 ? 210 : 80 + i * (260 / (n - 1));
                      return <line key={line.port} x1="207" y1={yc} x2="186" y2={yc} className="pm-fanline" markerEnd="url(#pm-arr-g)" />;
                    })}

                    {/* junction dots */}
                    <circle cx="750" cy="210" r="5" className="pm-dot pm-dot--blue" />
                    <circle cx="432" cy="210" r="5" className="pm-dot pm-dot--blue" />
                    {portMapTrace.terminalLines.map((line, i) => {
                      const n = portMapTrace.terminalLines.length;
                      const yc = n === 1 ? 210 : 80 + i * (260 / (n - 1));
                      return <circle key={line.port} cx="207" cy={yc} r="4" className="pm-dot pm-dot--green" />;
                    })}

                    {/* OLT node */}
                    <rect x="850" y="148" width="210" height="124" rx="12" className="pm-rect pm-rect--olt" />
                    <text x="955" y="174" textAnchor="middle" className="pm-hdr pm-hdr--olt">OLT</text>
                    <line x1="872" y1="181" x2="1038" y2="181" className="pm-sep" />
                    <text x="955" y="198" textAnchor="middle" className="pm-body">NAME: {portMapTrace.sourceEquipment}</text>
                    <line x1="872" y1="206" x2="1038" y2="206" className="pm-sep" />
                    <text x="955" y="224" textAnchor="middle" className="pm-body">-----</text>
                    <line x1="872" y1="231" x2="1038" y2="231" className="pm-sep" />
                    <text x="955" y="256" textAnchor="middle" className="pm-body">PORT: {portMapTrace.sourcePort}</text>

                    {/* CTS (transit) node */}
                    <rect x="540" y="148" width="210" height="124" rx="12" className="pm-rect pm-rect--transit" />
                    <text x="645" y="174" textAnchor="middle" className="pm-hdr pm-hdr--transit">SPLITTER (1/8)</text>
                    <line x1="562" y1="181" x2="728" y2="181" className="pm-sep" />
                    <text x="645" y="198" textAnchor="middle" className="pm-body">NAME: {portMapTrace.middleEquipment}</text>
                    <line x1="562" y1="206" x2="728" y2="206" className="pm-sep" />
                    <text x="645" y="224" textAnchor="middle" className="pm-body">-----</text>
                    <line x1="562" y1="231" x2="728" y2="231" className="pm-sep" />
                    <text x="645" y="256" textAnchor="middle" className="pm-body">LEVEL: 1</text>

                    {/* SP (destination) node */}
                    <rect x="230" y="148" width="198" height="124" rx="12" className="pm-rect pm-rect--dest" />
                    <text x="329" y="174" textAnchor="middle" className="pm-hdr pm-hdr--dest">SPLITTER (1/{portMapTrace.terminalLines.length})</text>
                    <line x1="252" y1="181" x2="406" y2="181" className="pm-sep" />
                    <text x="329" y="198" textAnchor="middle" className="pm-body">NAME: {portMapTrace.destinationEquipment}</text>
                    <line x1="252" y1="206" x2="406" y2="206" className="pm-sep" />
                    <text x="329" y="224" textAnchor="middle" className="pm-body">-----</text>
                    <line x1="252" y1="231" x2="406" y2="231" className="pm-sep" />
                    <text x="329" y="256" textAnchor="middle" className="pm-body">LEVEL: 2</text>

                    {/* terminal port-status boxes */}
                    {portMapTrace.terminalLines.map((line, i) => {
                      const n = portMapTrace.terminalLines.length;
                      const yc = n === 1 ? 210 : 80 + i * (260 / (n - 1));
                      const yt = yc - 52;
                      return (
                        <g key={line.port}>
                          <rect x="0" y={yt} width="182" height="104" rx="12" className="pm-rect pm-rect--terminal" />
                          <text x="91" y={yt + 21} textAnchor="middle" className="pm-hdr pm-hdr--terminal">Port Status</text>
                          <line x1="12" y1={yt + 28} x2="170" y2={yt + 28} className="pm-sep" />
                          <text x="91" y={yt + 46} textAnchor="middle" className="pm-body">client</text>
                          <line x1="12" y1={yt + 54} x2="170" y2={yt + 54} className="pm-sep" />
                          <text x="91" y={yt + 72} textAnchor="middle" className="pm-body">Port: {line.port}</text>
                          <line x1="12" y1={yt + 80} x2="170" y2={yt + 80} className="pm-sep" />
                          <text x="91" y={yt + 98} textAnchor="middle" className="pm-body">Line: {line.lineCode}</text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : null}
            </section>
          </>
        ) : (
          <>
            <section className="stats-grid" aria-label="Dashboard overview">
              {dashboardStats.map(stat => (
                <div key={stat.id} className="stat-card panel">
                  <div className={`stat-icon${stat.icon.length > 1 ? ' stat-icon--wide' : ''}`}>{stat.icon}</div>
                  <div className="stat-copy">
                    <strong className="stat-value">{stat.value}</strong>
                    <span className="stat-label">{stat.label}</span>
                  </div>
                </div>
              ))}
            </section>

            <section className="panel filter-bar">
              <h2 className="panel-title">Fiber Availability Check</h2>

              <div className="filter-row">
                <div className="filter-field">
                  <label htmlFor="city">City</label>
                  <select id="city" value={selectedCity} onChange={onCityChange}>
                    <option value="">{cities.length ? 'Select City' : 'Loading...'}</option>
                    {cities.map(city => (
                      <option key={city.CityId} value={city.CityId}>
                        {city.CityName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field">
                  <label htmlFor="street">Street</label>
                  <select id="street" value={selectedStreet} onChange={onStreetChange} disabled={!streets.length}>
                    <option value="">{streets.length ? 'Select Street' : '-'}</option>
                    {streets.map(street => (
                      <option key={street.Id} value={street.Id}>
                        {street.Name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field">
                  <label htmlFor="building">Building Number</label>
                  <select id="building" value={selectedBuilding} onChange={onBuildingChange} disabled={!buildingOptions.length}>
                    <option value="">{buildingOptions.length ? 'Select Building' : '-'}</option>
                    {buildingOptions.map(number => (
                      <option key={number} value={number}>
                        {number}
                      </option>
                    ))}
                  </select>
                </div>

                <button className="btn-primary" onClick={onSearch} disabled={!selectedStreet}>
                  Check Availability
                </button>
              </div>
            </section>

            {error && <div className="error-banner">{error}</div>}

            <section className="panel table-panel">
              <div className="panel-header-row">
                <h2 className="panel-title">Fiber Sites</h2>
                {sites.length > 0 && <span className="badge">{sites.length} results</span>}
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Site ID</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>House</th>
                      <th>Last Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="empty-cell">
                          Loading...
                        </td>
                      </tr>
                    ) : sites.length > 0 ? (
                      sites.map(site => (
                        <tr key={site.Id}>
                          <td>
                            <button className="site-link" type="button" onClick={() => onOpenSiteDetails(site)}>
                              #{site.Id}
                            </button>
                          </td>
                          <td>{formatSiteType(site.Type)}</td>
                          <td>
                            <span className={`status-pill ${site.Active ? 'status-active' : 'status-inactive'}`}>
                              {site.Active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td>{site.HouseNumber ?? '-'}</td>
                          <td>{formatDateOnly(site.LastUpdate)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="empty-cell">
                          No site data. Use the filters above to search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {equipmentTypeModalOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeEquipmentTypeModal}>
          <div
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="equipment-type-title"
            aria-describedby="equipment-type-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="equipment-type-title" className="app-modal__title">Add Equipment</h2>
              <button className="app-modal__close" type="button" onClick={closeEquipmentTypeModal} aria-label="Close equipment type popup">
                x
              </button>
            </div>
            <p id="equipment-type-message" className="app-modal__message">Select an equipment type from the server list.</p>

            {equipmentTypeError && <div className="error-banner equipment-type-modal__error">{equipmentTypeError}</div>}

            {equipmentTypeLoading ? (
              <div className="detail-empty">Loading equipment types...</div>
            ) : equipmentTypeOptions.length > 0 ? (
              <div className="equipment-type-modal__list" role="listbox" aria-label="Equipment type list">
                {equipmentTypeOptions.map(option => (
                  <label
                    key={option.id}
                    className={`equipment-type-option${selectedEquipmentTypeId === option.id ? ' equipment-type-option--selected' : ''}`}
                  >
                    <input
                      className="equipment-type-option__radio"
                      type="radio"
                      name="equipment-type"
                      value={option.id}
                      checked={selectedEquipmentTypeId === option.id}
                      onChange={() => setSelectedEquipmentTypeId(option.id)}
                    />
                    <span className="equipment-type-option__text">{option.label}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="assign-sites-modal__empty">No equipment types were returned from the server.</div>
            )}

            <div className="app-modal__actions app-modal__actions--split">
              <button className="btn-primary app-modal__button" type="button" onClick={() => void onCreateEquipmentType()} disabled={!selectedEquipmentType || equipmentTypeSaving}>
                {equipmentTypeSaving ? 'Creating...' : 'Create'}
              </button>
              <button className="ghost-btn app-modal__button" type="button" onClick={closeEquipmentTypeModal} disabled={equipmentTypeSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {assignSitesModalOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeAssignSitesModal}>
          <div
            className="app-modal app-modal--wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-sites-title"
            aria-describedby="assign-sites-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="assign-sites-title" className="app-modal__title">Assign Sites</h2>
              <button className="app-modal__close" type="button" onClick={closeAssignSitesModal} aria-label="Close site assignment">
                x
              </button>
            </div>
            <p id="assign-sites-message" className="app-modal__message">
              Select the sites you want to assign to site #{selectedSiteInfo?.Id ?? '-'}.
            </p>

            {assignableSitesError && <div className="error-banner assign-sites-modal__error">{assignableSitesError}</div>}

            <div className="assign-sites-modal__toolbar">
              <span className="assign-sites-modal__selection">{selectedAssignableSiteIds.length} selected</span>
              <button
                className="ghost-btn"
                type="button"
                onClick={toggleAllAssignableSites}
                disabled={assignableSitesLoading || assignSitesSaving || assignableSites.length === 0}
              >
                {areAllAssignableSitesSelected ? 'Clear all' : 'Select all'}
              </button>
            </div>

            {assignableSitesLoading ? (
              <div className="detail-empty">Loading sites...</div>
            ) : assignableSites.length > 0 ? (
              <div className="table-scroll assign-sites-modal__table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          className="assign-sites-modal__checkbox"
                          type="checkbox"
                          checked={areAllAssignableSitesSelected}
                          onChange={toggleAllAssignableSites}
                          aria-label="Select all sites"
                        />
                      </th>
                      <th>Type</th>
                      <th>City</th>
                      <th>Street</th>
                      <th>Building Num</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignableSites.map(site => (
                      <tr key={site.Id}>
                        <td>
                          <input
                            className="assign-sites-modal__checkbox"
                            type="checkbox"
                            checked={selectedAssignableSiteIds.includes(site.Id)}
                            onChange={() => toggleAssignableSiteSelection(site.Id)}
                            aria-label={`Select site ${site.Id}`}
                          />
                        </td>
                        <td>{site.Type}</td>
                        <td>{site.City}</td>
                        <td>{site.Street}</td>
                        <td>{site.BuildingNumber}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="assign-sites-modal__empty">No sites were returned from getAllSites.</div>
            )}

            <div className="app-modal__actions app-modal__actions--split">
              <button
                className="btn-primary app-modal__button"
                type="button"
                onClick={() => void onAssignSitesToCurrentSite()}
                disabled={!hasSelectedAssignableSites || assignableSitesLoading || assignSitesSaving}
              >
                {assignSitesSaving ? 'Assigning...' : 'Assign Sites'}
              </button>
              <button className="ghost-btn app-modal__button" type="button" onClick={closeAssignSitesModal} disabled={assignSitesSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {connectOptionsModalOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeConnectOptionsModal}>
          <div
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-options-title"
            aria-describedby="connect-options-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="connect-options-title" className="app-modal__title">Connect to Network</h2>
              <button className="app-modal__close" type="button" onClick={closeConnectOptionsModal} aria-label="Close connect options popup">
                x
              </button>
            </div>
            <p id="connect-options-message" className="app-modal__message">
              host: {connectOptionsHost || selectedEquipmentConfig.host || selectedEquipmentHost || '-'} Assigned site #{connectOptionsSiteId ?? '-'}
            </p>

            {connectOptionsError && <div className="error-banner equipment-type-modal__error">{connectOptionsError}</div>}

            {connectOptionsLoading ? (
              <div className="detail-empty">Loading connect options...</div>
            ) : connectOptions.length > 0 ? (
              <div className="equipment-type-modal__list" role="listbox" aria-label="Sequence number list">
                {connectOptions.map(option => (
                  <label
                    key={`${option.host || 'host'}-${option.id}`}
                    className={`equipment-type-option${selectedConnectPortId === option.id ? ' equipment-type-option--selected' : ''}`}
                  >
                    <input
                      className="equipment-type-option__radio"
                      type="radio"
                      name="connect-seq-num"
                      value={option.id}
                      checked={selectedConnectPortId === option.id}
                      onChange={() => {
                        setSelectedConnectPortId(option.id);
                        setSelectedConnectSeqNum(option.seqNum);
                      }}
                    />
                    <span className="equipment-type-option__text">port number: {option.seqNum}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="assign-sites-modal__empty">No port number options were returned from getOptionsConnect.</div>
            )}

            <div className="app-modal__actions app-modal__actions--split">
              <button className="btn-primary app-modal__button" type="button" onClick={() => void onConfirmConnectOption()} disabled={!selectedConnectPortId || !selectedConnectSeqNum || connectOptionsLoading || connectOptionsSaving || connectOptions.length === 0}>
                {connectOptionsSaving ? 'Connecting...' : 'Connect'}
              </button>
              <button className="ghost-btn app-modal__button" type="button" onClick={closeConnectOptionsModal} disabled={connectOptionsLoading || connectOptionsSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {findEquipmentModal.isOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeFindEquipmentModal}>
          <div
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="find-equipment-title"
            aria-describedby="find-equipment-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="find-equipment-title" className="app-modal__title">Find Equipment</h2>
              <button className="app-modal__close" type="button" onClick={closeFindEquipmentModal} aria-label="Close find equipment popup">
                x
              </button>
            </div>
            <p id="find-equipment-message" className="app-modal__message">
              Enter the equipment host name. The app will call the server and open the equipment page when a match is returned.
            </p>

            {findEquipmentModal.error && <div className="error-banner equipment-type-modal__error">{findEquipmentModal.error}</div>}

            <form className="find-equipment-modal__form" onSubmit={onFindEquipmentSubmit}>
              <label className="filter-field find-equipment-modal__field" htmlFor="find-equipment-host">
                <span>Equipment Host Name</span>
                <input
                  id="find-equipment-host"
                  className="input"
                  type="text"
                  value={findEquipmentModal.host}
                  onChange={onFindEquipmentHostChange}
                  placeholder="Enter host name"
                  autoFocus
                  disabled={findEquipmentModal.isLoading}
                />
              </label>

              <div className="app-modal__actions app-modal__actions--split">
                <button className="btn-primary app-modal__button" type="submit" disabled={findEquipmentModal.isLoading}>
                  {findEquipmentModal.isLoading ? 'Finding...' : 'Find Equipment'}
                </button>
                <button className="ghost-btn app-modal__button" type="button" onClick={closeFindEquipmentModal} disabled={findEquipmentModal.isLoading}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {findLinecodeModal.isOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeFindLinecodeModal}>
          <div
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="find-linecode-title"
            aria-describedby="find-linecode-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="find-linecode-title" className="app-modal__title">Find Linecode</h2>
              <button className="app-modal__close" type="button" onClick={closeFindLinecodeModal} aria-label="Close find linecode popup">
                x
              </button>
            </div>
            <p id="find-linecode-message" className="app-modal__message">
              Enter the linecode. This popup matches the equipment lookup flow and is ready for a linecode search action.
            </p>

            {findLinecodeModal.error && <div className="error-banner equipment-type-modal__error">{findLinecodeModal.error}</div>}

            <form className="find-equipment-modal__form" onSubmit={onFindLinecodeSubmit}>
              <label className="filter-field find-equipment-modal__field" htmlFor="find-linecode-value">
                <span>Linecode</span>
                <input
                  id="find-linecode-value"
                  className="input"
                  type="text"
                  value={findLinecodeModal.linecode}
                  onChange={onFindLinecodeChange}
                  placeholder="Enter linecode"
                  autoFocus
                  disabled={findLinecodeModal.isLoading}
                />
              </label>

              <div className="app-modal__actions app-modal__actions--split">
                <button className="btn-primary app-modal__button" type="submit" disabled={findLinecodeModal.isLoading}>
                  {findLinecodeModal.isLoading ? 'Finding...' : 'FIND'}
                </button>
                <button className="ghost-btn app-modal__button" type="button" onClick={closeFindLinecodeModal} disabled={findLinecodeModal.isLoading}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {feedbackModal.isOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeFeedbackModal}>
          <div
            className={`app-modal app-modal--${feedbackModal.tone}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="equipment-feedback-title"
            aria-describedby="equipment-feedback-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="equipment-feedback-title" className="app-modal__title">{feedbackModal.title}</h2>
              <button className="app-modal__close" type="button" onClick={closeFeedbackModal} aria-label="Close notification">
                x
              </button>
            </div>
            <p id="equipment-feedback-message" className="app-modal__message">{feedbackModal.message}</p>
            <div className="app-modal__actions">
              <button className="btn-primary app-modal__button" type="button" onClick={closeFeedbackModal}>OK</button>
            </div>
          </div>
        </div>
      )}

      {availabilityModal.isOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeAvailabilityModal}>
          <div
            className="app-modal app-modal--success"
            role="dialog"
            aria-modal="true"
            aria-labelledby="availability-modal-title"
            aria-describedby="availability-modal-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="availability-modal-title" className="app-modal__title">Availability Status</h2>
              <button className="app-modal__close" type="button" onClick={closeAvailabilityModal} aria-label="Close availability popup">
                x
              </button>
            </div>
            <div id="availability-modal-message" className="availability-modal__grid">
              <div className="availability-modal__row">
                <span className="availability-modal__label">Building</span>
                <strong className="availability-modal__value availability-modal__value--positive">ACTIVE</strong>
              </div>
              <div className="availability-modal__row">
                <span className="availability-modal__label">Equipment</span>
                <strong className="availability-modal__value availability-modal__value--positive">CONNECTED</strong>
              </div>
              <div className="availability-modal__row">
                <span className="availability-modal__label">Free Ports</span>
                <strong className="availability-modal__value availability-modal__value--positive">AVAILABLE</strong>
              </div>
              <div className="availability-modal__row">
                <span className="availability-modal__label">Type</span>
                <strong className="availability-modal__value">GPON</strong>
              </div>
              <div className="availability-modal__row">
                <span className="availability-modal__label">Max Speed</span>
                <strong className="availability-modal__value">1 Gbps</strong>
              </div>
            </div>
            <div className="app-modal__actions">
              <button className="btn-primary app-modal__button" type="button" onClick={closeAvailabilityModal}>OK</button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmModal.isOpen && (
        <div className="app-modal-backdrop" role="presentation" onClick={closeDeleteConfirmModal}>
          <div
            className="app-modal app-modal--error"
            role="dialog"
            aria-modal="true"
            aria-labelledby="equipment-delete-title"
            aria-describedby="equipment-delete-message"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-modal__header">
              <h2 id="equipment-delete-title" className="app-modal__title">Delete Equipment</h2>
              <button className="app-modal__close" type="button" onClick={closeDeleteConfirmModal} aria-label="Close delete confirmation">
                x
              </button>
            </div>
            <p id="equipment-delete-message" className="app-modal__message">{deleteConfirmModal.message}</p>
            <div className="app-modal__actions app-modal__actions--split">
              <button className="app-button-danger app-modal__button" type="button" onClick={onConfirmDeleteEquipment} disabled={equipmentConfigSaving}>
                {equipmentConfigSaving ? 'Deleting...' : 'Delete'}
              </button>
              <button className="ghost-btn app-modal__button" type="button" onClick={closeDeleteConfirmModal} disabled={equipmentConfigSaving}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
