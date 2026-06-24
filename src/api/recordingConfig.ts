import request from '../utils/request'
import type { RecordingConfig } from '../types'

export const recordingConfigApi = {
  // Get recording configuration
  getConfig: () => request.get<RecordingConfig>('/recording-config'),
  
  // Update recording configuration
  updateConfig: (data: RecordingConfig) => request.put<RecordingConfig>('/recording-config', data)
}
