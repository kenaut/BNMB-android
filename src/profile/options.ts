/** 个人资料选项与展示文案：性别、JLPT、国家 / 地区及一级行政区 */
import type { Gender, JlptLevel, ProfileContact } from "../storage/progress";

export interface Option<T extends string> {
  value: T;
  label: string;
}

export const GENDER_OPTIONS: readonly Option<Gender>[] = [
  { value: "male", label: "男" },
  { value: "female", label: "女" },
  { value: "other", label: "其他" },
  { value: "private", label: "不愿透露" },
];

export const JLPT_OPTIONS: readonly Option<JlptLevel>[] = [
  { value: "N1", label: "N1" },
  { value: "N2", label: "N2" },
  { value: "N3", label: "N3" },
  { value: "N4", label: "N4" },
  { value: "N5", label: "N5" },
  { value: "none", label: "无 JLPT 成绩" },
];

export interface CountryOption {
  code: string;
  label: string;
  /** 一级行政区；空数组表示该国家 / 地区不提供内置列表，由用户自由填写 */
  regions: readonly string[];
}

const CHINA_REGIONS = [
  "北京",
  "天津",
  "河北",
  "山西",
  "内蒙古",
  "辽宁",
  "吉林",
  "黑龙江",
  "上海",
  "江苏",
  "浙江",
  "安徽",
  "福建",
  "江西",
  "山东",
  "河南",
  "湖北",
  "湖南",
  "广东",
  "广西",
  "海南",
  "重庆",
  "四川",
  "贵州",
  "云南",
  "西藏",
  "陕西",
  "甘肃",
  "青海",
  "宁夏",
  "新疆",
  "台湾",
  "香港",
  "澳门",
] as const;

const JAPAN_REGIONS = [
  "北海道",
  "青森",
  "岩手",
  "宫城",
  "秋田",
  "山形",
  "福岛",
  "茨城",
  "栃木",
  "群马",
  "埼玉",
  "千叶",
  "东京",
  "神奈川",
  "新潟",
  "富山",
  "石川",
  "福井",
  "山梨",
  "长野",
  "岐阜",
  "静冈",
  "爱知",
  "三重",
  "滋贺",
  "京都",
  "大阪",
  "兵库",
  "奈良",
  "和歌山",
  "鸟取",
  "岛根",
  "冈山",
  "广岛",
  "山口",
  "德岛",
  "香川",
  "爱媛",
  "高知",
  "福冈",
  "佐贺",
  "长崎",
  "熊本",
  "大分",
  "宫崎",
  "鹿儿岛",
  "冲绳",
] as const;

/** 国家 / 地区只列常见项；其余归入「其他」，一级行政区自由填写 */
export const COUNTRY_OPTIONS: readonly CountryOption[] = [
  { code: "CN", label: "中国", regions: CHINA_REGIONS },
  { code: "JP", label: "日本", regions: JAPAN_REGIONS },
  { code: "KR", label: "韩国", regions: [] },
  { code: "SG", label: "新加坡", regions: [] },
  { code: "MY", label: "马来西亚", regions: [] },
  { code: "TH", label: "泰国", regions: [] },
  { code: "VN", label: "越南", regions: [] },
  { code: "PH", label: "菲律宾", regions: [] },
  { code: "ID", label: "印度尼西亚", regions: [] },
  { code: "IN", label: "印度", regions: [] },
  { code: "US", label: "美国", regions: [] },
  { code: "CA", label: "加拿大", regions: [] },
  { code: "GB", label: "英国", regions: [] },
  { code: "FR", label: "法国", regions: [] },
  { code: "DE", label: "德国", regions: [] },
  { code: "AU", label: "澳大利亚", regions: [] },
  { code: "RU", label: "俄罗斯", regions: [] },
  { code: "BR", label: "巴西", regions: [] },
  { code: "OTHER", label: "其他", regions: [] },
];

export function findCountry(code?: string): CountryOption | undefined {
  return code ? COUNTRY_OPTIONS.find((c) => c.code === code) : undefined;
}

export function genderLabel(gender?: Gender): string {
  return GENDER_OPTIONS.find((o) => o.value === gender)?.label ?? "未设置";
}

export function jlptLabel(level?: JlptLevel): string {
  return JLPT_OPTIONS.find((o) => o.value === level)?.label ?? "未设置";
}

export function countryLabel(code?: string): string {
  return findCountry(code)?.label ?? "未设置";
}

/** 地区展示：国家 · 一级行政区 */
export function formatRegion(country?: string, region?: string): string {
  const name = findCountry(country)?.label;
  if (!name) return region || "未设置";
  return region ? `${name} · ${region}` : name;
}

export function contactLabel(contact?: ProfileContact): string {
  return contact ? `${contact.platform}：${contact.id}` : "未设置";
}
