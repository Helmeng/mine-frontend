import request from '../utils/request'
import type { Camera } from '../types'

export const cameraApi = {
  list: () => request.get<Camera[]>('/cameras'),
  page: (params: any) => request.post('/cameras/page', params),
  getById: (id: number) => request.get<Camera>(`/cameras/${id}`),
  create: (data: Camera) => request.post('/cameras', data),
  update: (id: number, data: Camera) => request.put(`/cameras/${id}`, data),
  delete: (id: number) => request.delete(`/cameras/${id}`)
}
