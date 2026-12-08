export interface Owner {
  _id: string;
  name: string;
  phone: string;
}

export interface Court {
  _id: string;
  name: string;
  pricePerHour?: number;
  priceMorning: number;
  priceEvening: number;
  sportType: string;
  image?: string;
  images?: string[];
  locationUrl?: string;
}

export interface Venue {
  _id: string;
  name: string;
  phone: string;
  locationUrl?: string;
  operatingHours?: number;
  openTime?: string;
  closeTime?: string;
  eveningStartTime?: string;
  workingDays?: number[];
  address?: { area: string; city: string; details?: string };
  owner?: { _id: string; name: string; phone: string };
  courts?: Court[];
}

export interface Customer {
  _id: string;
  name: string;
  email: string;
  phone: string;
  bookingCount: number;
  createdAt: string;
}

export interface PaymentAccount {
  _id: string;
  type: string;
  identifier: string;
  accountName: string;
  isActive: boolean;
  lastUsedAt: string;
  lastTransferReceivedAt?: string;
  totalMoneyCollected?: number;
}

export interface CourtBlock {
  _id: string;
  venue: { _id: string; name: string };
  court: { _id: string; name: string; sportType: string };
  blockType: string;
  startTime: string;
  endTime: string;
  notes: string;
  recurrenceId?: string;
}

export interface GroupedCourtBlock {
  recurrenceId: string;
  venue: { _id: string; name: string };
  court: { _id: string; name: string; sportType: string };
  blockType: string;
  notes: string;
  startTimeHour: string;
  endTimeHour: string;
  minDate: Date;
  maxDate: Date;
  blocks: CourtBlock[];
}

export interface Employee {
  _id: string;
  name: string;
  email: string;
  phone: string;
  venue?: { _id: string; name: string };
  createdAt: string;
}

export interface VenueRequest {
  _id: string;
  venueName: string;
  area: string;
  venuePhone?: string;
  requesterRole: "player" | "owner";
  notes?: string;
  status: "pending" | "contacted" | "added";
  submitterName?: string;
  submitterPhone?: string;
  createdAt: string;
}

export interface Academy {
  _id: string;
  name: string;
  venue: { _id: string; name: string; address?: { area?: string; city?: string } };
  sportType: string;
  description?: string;
  ageGroup?: string;
  minAge?: number | null;
  maxAge?: number | null;
  scheduleText?: string;
  trainingDays?: number[];
  image?: string;
  images?: string[];
  monthlyPrice: number;
  paymentMode: "full" | "deposit";
  depositType: "percentage" | "fixed";
  depositValue: number;
  commissionType: "percentage" | "fixed";
  commissionValue: number;
  trackingMode: "days" | "sessions";
  durationDays: number;
  sessionsPerMonth: number;
  siblingOffer?: {
    enabled: boolean;
    twoSiblingsPrice: number;
    extraSiblingPrice: number;
    requireProofImage: boolean;
  };
  isActive: boolean;
  createdAt: string;
}

export type TabKey =
  | "owner"
  | "employees"
  | "venue"
  | "court"
  | "academies"
  | "manage"
  | "block"
  | "customers"
  | "accounts"
  | "requests";
