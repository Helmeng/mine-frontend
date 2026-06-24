import request from '../utils/request'
import type { ViolationEventHandle, PageResult } from '../types'

export const violationEventHandleApi = {
  list: () => request.get<ViolationEventHandle[]>('/violation-event-handles'),
  
  page: (data: any) => request.post<PageResult<ViolationEventHandle>>('/violation-event-handles/page', data),
  
  getById: (id: number) => request.get<ViolationEventHandle>(`/violation-event-handles/${id}`),
  
  create: (data: any) => request.post('/violation-event-handles', data),
  
  update: (id: number, data: any) => request.put(`/violation-event-handles/${id}`, data),
  
  delete: (id: number) => request.delete(`/violation-event-handles/${id}`),
}
