import request from '../utils/request'
import type { Device, PageResult } from '../types'

export const deviceApi = {
  list: () => request.get<Device[]>('/devices'),
  
  page: (data: any) => request.post<PageResult<Device>>('/devices/page', data),
  
  getById: (id: number) => request.get<Device>(`/devices/${id}`),
  
  create: (data: any) => request.post('/devices', data),
  
  update: (id: number, data: any) => request.put(`/devices/${id}`, data),
  
  delete: (id: number) => request.delete(`/devices/${id}`),
}
