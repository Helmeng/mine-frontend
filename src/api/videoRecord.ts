import request from '../utils/request'
import type { PageResult, VideoRecord } from '../types'

export const videoRecordApi = {
  // Start recording for a camera
  startRecording: (cameraId: number) => 
    request.post('/video-records/start', { cameraId }),
  
  // Stop recording for a camera
  stopRecording: (cameraId: number) => 
    request.post('/video-records/stop', { cameraId }),
  
  // Get all video records with pagination
  list: (params: { pageNo: number; pageSize: number }) => 
    request.get<PageResult<VideoRecord>>('/video-records/list', { params }),
  
  // Get video records by camera ID with pagination
  getByCamera: (cameraId: number, params: { pageNo: number; pageSize: number }) => 
    request.get<PageResult<VideoRecord>>(`/video-records/camera/${cameraId}`, { params }),
  
  // Get video records by time range with pagination
  getByTimeRange: (params: { 
    startTime: string
    endTime: string
    pageNo: number
    pageSize: number 
  }) => 
    request.get<PageResult<VideoRecord>>('/video-records/range', { params }),
  
  // Get video record by ID
  getById: (id: number) => 
    request.get<VideoRecord>(`/video-records/${id}`),
  
  // Delete a video record
  delete: (id: number) => 
    request.delete(`/video-records/${id}`)
}
