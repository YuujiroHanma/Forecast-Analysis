export type MonthKey = 'aug' | 'sep' | 'oct' | 'nov' | 'dec';

export type MonthLabels = [string, string, string, string, string];

export const DEFAULT_MONTH_LABELS: MonthLabels = [
  'AUG-2026',
  'SEP-2026',
  'OCT-2026',
  'NOV-2026',
  'DEC-2026',
];

export interface ForecastRow {
  id: string;
  plantName?: string;
  customerName?: string;
  partNumber: string;
  aug: number;
  sep: number;
  oct: number;
  nov: number;
  dec: number;
}

export interface ForecastSnapshot {
  id: string;
  name: string;
  fileName?: string;
  uploadedAt: string;
  monthLabels: MonthLabels;
  rows: ForecastRow[];
  isBaselineDefault?: boolean;
}

export type ImportMode = 'new_version' | 'append' | 'replace';

export interface WaterfallItem {
  name: string;
  displayLabel: string;
  base: number;
  value: number;
  change: number;
  isTotal?: boolean;
  type: 'total' | 'positive' | 'negative';
  formattedChange: string;
}

export interface VarianceDriver {
  partNumber: string;
  fromValue: number;
  toValue: number;
  delta: number;
  percentageChange: number;
}

export type Language = 'bg' | 'en';

export type QuickFilter = 'all' | 'active' | 'volatility' | 'phase_in' | 'phase_out' | 'zero';

export interface AISummaryResponse {
  summary: string;
  keyTakeaways: string[];
  risks: string[];
  recommendations: string[];
}
