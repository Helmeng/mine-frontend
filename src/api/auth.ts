import request from '../utils/request'
import type { LoginRequest, LoginResponse, RegisterRequest } from '../types'

export const authApi = {
  login: (data: LoginRequest) => request.post<LoginResponse>('/auth/login', data),
  
  register: (data: RegisterRequest) => request.post<void>('/auth/register', data),
}
