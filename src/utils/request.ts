import axios from 'axios'
import type { AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'

interface CustomAxiosRequestConfig extends AxiosRequestConfig {
  showError?: boolean
}

const request = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

request.interceptors.response.use(
  (response) => {
    const { code, message, data } = response.data
    if (code === 200) {
      return data
    } else {
      const showError = (response.config as CustomAxiosRequestConfig)?.showError !== false
      if (showError) {
        ElMessage.error(message || '请求失败')
      }
      return Promise.reject(new Error(message || '请求失败'))
    }
  },
  (error) => {
    const showError = (error.config as CustomAxiosRequestConfig)?.showError !== false
    const message = error.response?.data?.message || error.message || '网络错误'
    if (showError) {
      ElMessage.error(message)
    }
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// Add type augmentation for axios config
declare module 'axios' {
  interface AxiosRequestConfig {
    showError?: boolean
  }
}

export default request
