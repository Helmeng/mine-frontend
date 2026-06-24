import request from '../utils/request'
import type { Department, PageResult } from '../types'

export const departmentApi = {
  list: () => request.get<Department[]>('/departments'),
  
  page: (data: any) => request.post<PageResult<Department>>('/departments/page', data),
  
  getById: (id: number) => request.get<Department>(`/departments/${id}`),
  
  create: (data: any) => request.post('/departments', data),
  
  update: (id: number, data: any) => request.put(`/departments/${id}`, data),
  
  delete: (id: number) => request.delete(`/departments/${id}`),
}
