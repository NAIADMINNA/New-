const PREFIXES = ['ว่าที่ร้อยโท ', 'ว่าที่ร้อยโท', 'นางสาว', 'นาง', 'นาย'];

export function stripThaiPrefix(fullName: string): string {
  const trimmed = fullName.trim();
  for (const prefix of PREFIXES) {
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim();
    }
  }
  return trimmed;
}

export function getThaiInitial(fullName: string): string {
  const core = stripThaiPrefix(fullName);
  const match = core.match(/[ก-ฮA-Za-z]/);
  return match ? match[0] : core.charAt(0) || '?';
}

const AVATAR_PALETTE = [
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-800',
  'bg-teal-100 text-teal-800',
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-700',
] as const;

export function getAvatarColorClass(seq: number): string {
  return AVATAR_PALETTE[Math.abs(seq) % AVATAR_PALETTE.length];
}

export interface SearchQueryValidation {
  canSearch: boolean;
  normalized: string;
  isNumeric: boolean;
  hint: string | null;
}

export function validateStaffSearchQuery(rawQuery: string): SearchQueryValidation {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return {
      canSearch: false,
      normalized: '',
      isNumeric: false,
      hint: null,
    };
  }

  if (/^\d+$/.test(trimmed)) {
    return {
      canSearch: true,
      normalized: trimmed,
      isNumeric: true,
      hint: null,
    };
  }

  const withoutPrefix = stripThaiPrefix(trimmed);
  if (withoutPrefix.length < 2) {
    return {
      canSearch: false,
      normalized: '',
      isNumeric: false,
      hint: 'กรุณาพิมพ์ชื่อจริงหรือนามสกุลอย่างน้อย 2 ตัวอักษร (โดยไม่ต้องใส่คำนำหน้า นาย/นาง/นางสาว)',
    };
  }

  return {
    canSearch: true,
    normalized: withoutPrefix.toLowerCase(),
    isNumeric: false,
    hint: null,
  };
}
