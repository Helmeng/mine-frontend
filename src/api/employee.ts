import request from '../utils/request'
import type { Employee, PageResult } from '../types'

export const employeeApi = {
  list: () => request.get<Employee[]>('/employees'),
  
  page: (data: any) => request.post<PageResult<Employee>>('/employees/page', data),
  
  getById: (id: number) => request.get<Employee>(`/employees/${id}`),
  
  create: (data: any) => request.post('/employees', data),
  
  update: (id: number, data: any) => request.put(`/employees/${id}`, data),
  
  delete: (id: number) => request.delete(`/employees/${id}`),
}
