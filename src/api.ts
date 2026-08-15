export const API_BASE_URL = 'https://localhost:5001/api';

const HTTPS_DEV_ERROR_MESSAGE = 'Unable to reach the server over HTTPS. If you are using a development certificate, trust the certificate for https://localhost:5001 and try again.';

class ApiNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiNetworkError';
  }
}

async function parseResponsePayload(response: Response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { message: text };
  }
}

export async function apiRequest(path: string, init: RequestInit = {}) {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });

    const payload = await parseResponsePayload(response);
    return { response, payload };
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiNetworkError(HTTPS_DEV_ERROR_MESSAGE);
    }

    throw error;
  }
}

export async function createEquipment(siteId: number, equipmentId: number) {
  const query = new URLSearchParams({
    site: String(siteId),
    equipmentid: String(equipmentId),
  });

  return apiRequest(`/backend/createEquipment?${query.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      site: siteId,
      equipmentid: equipmentId,
    }),
  });
}

export function getApiErrorMessage(error: unknown, fallbackMessage: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallbackMessage;
}