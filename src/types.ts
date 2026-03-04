export type RequestStatus =
  | 'Đã gửi'
  | 'Đã tiếp nhận'
  | 'Đang xử lý'
  | 'Đã xử lý'
  | 'Theo dõi'
  | 'Không thể xử lý';

export interface SupportRequest {
  id: number;
  content: string;
  department: string;
  request_time: string;
  receiver: string;
  status: RequestStatus;
  error_details?: string;
  evidence_image?: string;
  created_at: string;
  updated_at: string;
}

export interface Stats {
  total: number;
  byStatus: { status: string; count: number }[];
  completed: number;
  processing: number;
  daily: { date: string; count: number }[];
  monthly: { month: string; count: number }[];
}
