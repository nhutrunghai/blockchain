import { BlockData, Stage } from '../types';

export interface ValidationResult { valid: boolean; message?: string; }

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);

function validateObjectShape(value: unknown): ValidationResult {
  if (!isObject(value) || Object.keys(value).length === 0 || Object.keys(value).length > 30) {
    return { valid: false, message: 'data phải là object không rỗng với tối đa 30 trường.' };
  }
  for (const [key, item] of Object.entries(value)) {
    if (!key.trim() || key.length > 100 || forbiddenKeys.has(key)) {
      return { valid: false, message: 'Tên trường dữ liệu không hợp lệ.' };
    }
    if (typeof item === 'string' && item.length > 500) {
      return { valid: false, message: `Trường ${key} không được vượt quá 500 ký tự.` };
    }
    if (typeof item === 'number' && !Number.isFinite(item)) {
      return { valid: false, message: `Trường ${key} phải là số hữu hạn.` };
    }
    if (item !== null && typeof item === 'object') {
      return { valid: false, message: `Trường ${key} phải là giá trị đơn.` };
    }
  }
  return { valid: true };
}

function hasValue(data: BlockData, key: string): boolean {
  const value = data[key];
  return value !== undefined && value !== null && String(value).trim().length > 0;
}

export function validateBatchInput(batchCode: unknown, productName: unknown, data: unknown): ValidationResult {
  if (typeof batchCode !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{2,30}$/.test(batchCode.trim())) {
    return { valid: false, message: 'batchCode phải dài 3-31 ký tự, chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.' };
  }
  if (typeof productName !== 'string' || productName.trim().length < 2 || productName.trim().length > 120) {
    return { valid: false, message: 'productName phải dài từ 2 đến 120 ký tự.' };
  }
  return validateStageData('GIEO_TRONG', data);
}

export function validateStageData(stage: Stage, value: unknown): ValidationResult {
  const shape = validateObjectShape(value);
  if (!shape.valid) return shape;
  if (!isObject(value) || Object.keys(value).length === 0 || Object.keys(value).length > 30) {
    return { valid: false, message: 'data phải là object có từ 1 đến 30 trường.' };
  }
  const required: Record<Stage, string[]> = {
    GIEO_TRONG: ['Giống cây', 'Mã vùng trồng', 'Tên trang trại', 'Ngày xuống giống', 'Chứng nhận VietGAP'],
    THU_HOACH: ['Ngày thu hoạch', 'Sản lượng (kg)', 'Kết quả kiểm nghiệm dư lượng thuốc BVTV', 'Tên đơn vị thu hoạch'],
    DONG_GOI: ['Cơ sở đóng gói', 'Quy cách đóng gói', 'Ngày đóng gói', 'Hạn sử dụng', 'Nhiệt độ kho lạnh'],
    PHAN_PHOI: ['Đơn vị vận chuyển', 'Biển số xe', 'Nhiệt độ vận chuyển trung bình', 'Siêu thị/Điểm bán lên kệ'],
  };
  const missing = required[stage].filter((key) => !hasValue(value, key));
  if (missing.length) return { valid: false, message: `Thiếu trường bắt buộc: ${missing.join(', ')}.` };
  const numericKeys = ['Sản lượng (kg)', 'Nhiệt độ kho lạnh', 'Nhiệt độ vận chuyển trung bình'];
  for (const key of numericKeys) {
    if (key in value && !Number.isFinite(Number(value[key]))) return { valid: false, message: `${key} phải là số.` };
  }
  const dateKeys = Object.keys(value).filter((key) => key.includes('Ngày') || key.includes('Hạn sử dụng'));
  for (const key of dateKeys) {
    if (Number.isNaN(Date.parse(String(value[key])))) return { valid: false, message: `${key} không phải ngày hợp lệ.` };
  }
  if (stage === 'THU_HOACH' && !['Đạt', 'Không đạt'].includes(String(value['Kết quả kiểm nghiệm dư lượng thuốc BVTV']))) {
    return { valid: false, message: 'Kết quả kiểm nghiệm phải là Đạt hoặc Không đạt.' };
  }
  return { valid: true };
}

export function validateTamperData(value: unknown): ValidationResult {
  const shape = validateObjectShape(value);
  if (!shape.valid) return shape;
  if (!isObject(value) || Object.keys(value).length === 0) return { valid: false, message: 'Dữ liệu giả lập phải là object không rỗng.' };
  return { valid: true };
}
