import request from '../utils/request'
import type { Area, PageResult } from '../types'

export const areaApi = {
  list: () => request.get<Area[]>('/areas'),
  
  page: (data: any) => request.post<PageResult<Area>>('/areas/page', data),
  
  getById: (id: number) => request.get<Area>(`/areas/${id}`),
  
  create: (data: any) => 
    request.post('/areas', data),
  
  update: (id: number, data: any) => 
    request.put(`/areas/${id}`, data),
  
  delete: (id: number) => request.delete(`/areas/${id}`),
}
