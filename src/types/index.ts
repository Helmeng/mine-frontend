export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
}

export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}

export interface Department {
  id: number
  name: string
  code: string
  parentId: number | null
  status: number
  createdAt: string
  updatedAt: string
}

export interface Area {
  id: number
  name: string
  code: string
  parentId: number | null
  areaType: string
  riskLevel: number
  status: number
  createdAt: string
  updatedAt: string
}

export interface Device {
  id: number
  sn: string
  name: string
  deviceType: string
  areaId: number
  installLocation: string | null
  onlineStatus: number
  lastHeartbeat: string | null
  createdAt: string
  updatedAt: string
}

export interface Camera {
  id: number
  rtspUrl: string
  channelNo: number
  codec: string
  rtspUsername: string
  rtspPassword: string
  deviceId: number
}

export interface VideoRecord {
  id: number
  cameraId: number
  deviceId: number
  areaId: number
  segmentIndex: number
  startTime: string
  endTime: string
  durationSeconds: number
  filePath: string
  fileSize: number
  fileFormat: string
  recordingEnabled: number
  status: number
  createdAt: string
  updatedAt: string
}

export interface RecordingConfig {
  id: number
  segmentDuration: number
  saveDirectory: string
  createdAt: string
  updatedAt: string
}

export interface Employee {
  id: number
  employeeCode: string
  name: string
  username: string
  password?: string
  departmentId: number | null
  phone: string | null
  employmentStatus: number
  createdAt: string
  updatedAt: string
}

export interface ViolationEvent {
  id: number
  areaId: number
  deviceId: number | null
  cameraId: number | null
  employeeId: number | null
  eventType: string
  eventLevel: number
  confidence: number
  occurTime: string
  snapshotUrl: string
  videoClipUrl: string
  status: number
  createdAt: string
  updatedAt: string
}

export interface ViolationEventHandle {
  id: number
  eventId: number
  handlerEmployeeId: number | null
  action: string
  remark: string
  createdAt: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  employeeId: number
  username: string
  name: string
}

export interface RegisterRequest {
  employeeCode: string
  username: string
  password: string
  name: string
  phone?: string
  departmentId?: number
}
