import { MovieProviderError } from './providers/shared';

const errors = {
  provider_timeout: { status: 504, message: 'Nguồn phim phản hồi chậm. Vui lòng thử lại.' },
  provider_rate_limit: { status: 503, message: 'Nguồn phim đang quá tải. Vui lòng thử lại sau.' },
  provider_unavailable: { status: 502, message: 'Tạm thời không tải được dữ liệu phim.' },
  invalid_request: { status: 400, message: 'Tham số tìm kiếm không hợp lệ.' },
} as const;

export function movieApiError(error: unknown) {
  const code = error instanceof MovieProviderError ? error.code : 'provider_unavailable';
  return { code, ...errors[code] };
}

export function movieErrorResponse(code: keyof typeof errors) {
  const { status, message } = errors[code];
  const headers = { 'Cache-Control': 'no-store', ...(code === 'provider_rate_limit' ? { 'Retry-After': '60' } : {}) };
  return Response.json({ error: message, code }, { status, headers });
}
