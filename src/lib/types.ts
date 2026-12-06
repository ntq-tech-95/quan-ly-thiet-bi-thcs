export type UserRole = "ADMIN" | "PRINCIPAL" | "STAFF" | "TEACHER";
export type EquipmentType = "REUSABLE" | "CONSUMABLE";
export type EquipmentCondition = "GOOD" | "MAINTENANCE" | "BROKEN" | "DISPOSED";
export type BorrowStatus = "PENDING" | "APPROVED" | "RETURNED" | "REJECTED";
export type ReturnCondition = "GOOD" | "DAMAGED" | "LOST" | "CONSUMED";
export type MaintenanceStatus = "OPEN" | "IN_PROGRESS" | "FIXED" | "DISPOSED";

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  phone: string;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  code: string;
  description: string;
  color: string;
  equipment_count?: number;
}

export interface Equipment {
  id: number;
  code: string;
  name: string;
  category_id: number;
  category_name?: string;
  category_color?: string;
  type: EquipmentType;
  unit: string;
  total_qty: number;
  available_qty: number;
  location: string;
  condition: EquipmentCondition;
  purchase_year: number;
  unit_price: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface BorrowItem {
  id: number;
  request_id: number;
  equipment_id: number;
  equipment_code?: string;
  equipment_name?: string;
  equipment_unit?: string;
  equipment_type?: EquipmentType;
  quantity: number;
  returned_qty: number;
  return_condition: ReturnCondition | null;
  note: string;
}

export interface BorrowRequest {
  id: number;
  request_code: string;
  user_id: number;
  user_name?: string;
  user_department?: string;
  class_name: string;
  subject: string;
  lesson_period: string;
  purpose: string;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  status: BorrowStatus;
  approved_by: number | null;
  approver_name?: string | null;
  return_note: string;
  created_at: string;
  is_overdue?: boolean;
  items: BorrowItem[];
}

export interface MaintenanceLog {
  id: number;
  equipment_id: number;
  equipment_code?: string;
  equipment_name?: string;
  reported_by: number;
  reporter_name?: string;
  issue: string;
  quantity_affected: number;
  status: MaintenanceStatus;
  cost: number;
  resolution_note: string;
  reported_at: string;
  resolved_at: string | null;
}

export interface RoomBooking {
  id: number;
  room_name: string;
  teacher_name: string;
  class_name: string;
  subject: string;
  booking_date: string;
  session: "SANG" | "CHIEU";
  lesson_period: string;
  purpose: string;
  status: "BOOKED" | "COMPLETED" | "CANCELLED";
  created_at: string;
}

export interface DashboardData {
  summary: {
    totalEquipmentTypes: number;
    totalUnits: number;
    availableUnits: number;
    borrowedUnits: number;
    pendingRequests: number;
    activeBorrows: number;
    overdueBorrows: number;
    openMaintenance: number;
  };
  byCategory: Array<{
    id: number;
    name: string;
    code: string;
    color: string;
    itemCount: number;
    totalQty: number;
    availableQty: number;
  }>;
  overdueList: BorrowRequest[];
  recentBorrows: BorrowRequest[];
  recentMaintenance: MaintenanceLog[];
}
