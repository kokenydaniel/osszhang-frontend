export interface MeterReading {
  id: number;
  date: string;
  month: number;
  year: number;
  value: number;
  is_reset: boolean;
  consumption: number;
  is_estimated?: boolean;
  is_official?: boolean;
}

export type MeterServiceType = 'gas' | 'water' | 'electricity' | 'solar' | 'other';
export type MeterRole = 'main' | 'import' | 'export' | 'production';

export interface Meter {
  id: number;
  name: string;
  icon: string;
  unit: string;
  location: string;
  readings: MeterReading[];
  serviceId?: number | null;
  serviceType?: MeterServiceType | null;
  meterRole?: MeterRole | null;
  weatherLocationLabel?: string | null;
  weatherLatitude?: number | null;
  weatherLongitude?: number | null;
}

export interface CreateMeterPayload {
  name: string;
  icon?: string;
  unit: string;
  location: string;
  serviceId?: number | null;
  serviceType?: MeterServiceType | null;
  meterRole?: MeterRole | null;
  weatherLocationLabel?: string | null;
  weatherLatitude?: number | null;
  weatherLongitude?: number | null;
}

export type UpdateMeterPayload = Partial<CreateMeterPayload>;

export interface CreateReadingPayload {
  date: string;
  value: number;
  is_reset?: boolean;
  is_estimated?: boolean;
  is_official?: boolean;
  month?: number;
  year?: number;
}

export type UpdateReadingPayload = Partial<CreateReadingPayload>;
