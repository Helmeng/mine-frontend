<script setup lang="ts">
import { computed, ref, onMounted, watch, nextTick } from 'vue'
import dayjs from 'dayjs'
import { useAppStore } from '../stores/app'
import { ElMessage } from 'element-plus'
import { VideoPause, VideoPlay, CircleCheck, CircleClose, Setting } from '@element-plus/icons-vue'
import { videoRecordApi, cameraApi, deviceApi, areaApi, recordingConfigApi } from '../api'
import type { Camera, Device, Area, VideoRecord, RecordingConfig } from '../types'

const app = useAppStore()

type Clip = {
  id: string
  cameraName: string
  start: string
  end: string
  type: string
  size: string
}

const cameraId = ref<string>('')
const range = ref<[Date, Date]>([dayjs().subtract(2, 'hour').toDate(), new Date()])
const keyword = ref('')

// Recording control
const cameras = ref<Camera[]>([])
const devices = ref<Device[]>([])
const areas = ref<Area[]>([])
const allRecords = ref<VideoRecord[]>([]) // Store all records for client-side filtering
const records = ref<VideoRecord[]>([]) // Filtered records for display
const selectedCameraId = ref<number | null>(null)
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const recordingConfig = ref<RecordingConfig | null>(null)
const configDialogVisible = ref(false)
const configForm = ref({
  segmentDuration: 10,
  saveDirectory: '/var/recordings'
})

// Loading states
const loadingCameras = ref(false)
const loadingRecords = ref(false)
const loadingVideo = ref(false)

// Data loaded flags
const camerasLoaded = ref(false)
const allRecordsLoaded = ref(false)

// Live preview
const selectedCamera = ref<Camera | null>(null)
const proxyUrls = ref<Map<string, string>>(new Map())
const videoRefs = ref<Map<string, HTMLVideoElement>>(new Map())
const flvPlayers = ref<Map<string, any>>(new Map())
const loadingStates = ref<Map<string, boolean>>(new Map())
const errorStates = ref<Map<string, boolean>>(new Map())

// Recording state for immediate UI feedback
const recordingStates = ref<Map<number, number>>(new Map())

const cameraOptions = computed(() => {
  // Temporarily show all cameras to debug count issue
  return cameras.value
})

const current = computed(() => cameraOptions.value.find((c) => c.id === cameraId.value) ?? cameraOptions.value[0] ?? null)

const cameraList = computed(() => {
  // Create maps for faster lookups
  const deviceMap = new Map(devices.value.map(d => [d.id, d]))
  const areaMap = new Map(areas.value.map(a => [a.id, a]))
  
  return cameraOptions.value.map(camera => {
    const device = deviceMap.get(camera.deviceId)
    const area = device ? areaMap.get(device.areaId) : null
    // Use local recording state only, don't depend on records
    const localState = recordingStates.value.get(camera.id)
    return {
      ...camera,
      deviceName: device?.name || '未知设备',
      areaName: area?.name || '未知区域',
      recordingEnabled: localState !== undefined ? localState : (camera.recordingEnabled ?? 0),
    }
  })
})

const clips = computed(() => {
  // Create maps for faster lookups
  const cameraMap = new Map(cameras.value.map(c => [c.id, c]))
  const deviceMap = new Map(devices.value.map(d => [d.id, d]))
  
  // Filter records on client side
  let filteredRecords = allRecords.value
  
  // Filter by camera
  if (selectedCameraId.value) {
    filteredRecords = filteredRecords.filter(r => r.cameraId === selectedCameraId.value)
  }
  
  // Filter by time range
  if (range.value && range.value.length === 2) {
    filteredRecords = filteredRecords.filter(r => {
      return dayjs(r.startTime).isAfter(dayjs(range.value[0])) && 
             dayjs(r.endTime).isBefore(dayjs(range.value[1]))
    })
  }
  
  // Filter by keyword
  if (keyword.value) {
    filteredRecords = filteredRecords.filter(r => 
      r.id.toString().includes(keyword.value) || 
      r.filePath?.includes(keyword.value)
    )
  }
  
  // Apply pagination
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  const paginatedRecords = filteredRecords.slice(start, end)
  
  records.value = paginatedRecords // Update displayed records
  total.value = filteredRecords.length
  
  return paginatedRecords.map(record => {
    const camera = cameraMap.get(record.cameraId)
    const device = deviceMap.get(record.deviceId)
    return {
      id: `REC-${record.id}`,
      cameraName: camera ? (device?.name || `摄像头${record.cameraId}`) : '未知',
      start: record.startTime,
      end: record.endTime,
      type: record.status === 1 ? '已完成' : '录制中',
      size: `${(record.fileSize / 1024 / 1024).toFixed(2)}MB`,
      filePath: record.filePath,
      recordId: record.id
    }
  })
})

const playing = ref<string | null>(null)
const selectedClip = ref<any>(null)
const videoPlayerRef = ref<HTMLVideoElement | null>(null)

function play(id: string) {
  playing.value = id
  selectedClip.value = clips.value.find(c => c.id === id)
  // Load video when clip is selected
  if (selectedClip.value && selectedClip.value.filePath) {
    loadVideoForPlayback(selectedClip.value.filePath)
  }
}

function onRowClick(r: any) {
  play(r.id)
}

async function loadVideoForPlayback(filePath: string) {
  if (videoPlayerRef.value) {
    try {
      loadingVideo.value = true
      // Use direct video src with token as URL parameter for streaming
      const token = localStorage.getItem('token')
      const videoUrl = `/api/video-records/play?path=${encodeURIComponent(filePath)}&token=${encodeURIComponent(token || '')}`
      videoPlayerRef.value.src = videoUrl
      videoPlayerRef.value.load()
      videoPlayerRef.value.play().catch(err => console.error('Play error:', err))
      
      // Add event listeners to handle loading state
      const handleCanPlay = () => {
        loadingVideo.value = false
        videoPlayerRef.value?.removeEventListener('canplay', handleCanPlay)
        videoPlayerRef.value?.removeEventListener('loadeddata', handleLoadedData)
      }
      const handleLoadedData = () => {
        loadingVideo.value = false
        videoPlayerRef.value?.removeEventListener('canplay', handleCanPlay)
        videoPlayerRef.value?.removeEventListener('loadeddata', handleLoadedData)
      }
      
      videoPlayerRef.value.addEventListener('canplay', handleCanPlay)
      videoPlayerRef.value.addEventListener('loadeddata', handleLoadedData)
    } catch (error) {
      console.error('Failed to load video:', error)
      ElMessage.error('加载视频失败')
      loadingVideo.value = false
    }
  }
}

async function downloadVideo(filePath: string) {
  if (!filePath) {
    ElMessage.warning('文件路径不存在')
    return
  }
  try {
    const axios = (await import('axios')).default
    const token = localStorage.getItem('token')
    const response = await axios.get(`/api/video-records/play?path=${encodeURIComponent(filePath)}&token=${encodeURIComponent(token || '')}`, {
      responseType: 'blob'
    })
    
    // Create download link
    const blobUrl = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = filePath.split('/').pop() || 'video.mp4'
    link.click()
    
    // Clean up blob URL
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100)
  } catch (error) {
    console.error('Failed to download video:', error)
    ElMessage.error('下载失败')
  }
}

async function deleteVideo(recordId: number) {
  try {
    await videoRecordApi.delete(recordId)
    ElMessage.success('删除成功')
    // Remove from local allRecords instead of refetching
    allRecords.value = allRecords.value.filter(r => r.id !== recordId)
    if (selectedClip.value?.recordId === recordId) {
      selectedClip.value = null
      playing.value = null
    }
  } catch (error) {
    console.error(error)
    ElMessage.error('删除失败')
  }
}

async function fetchCameras() {
  if (camerasLoaded.value) return // Prevent duplicate fetches
  try {
    loadingCameras.value = true
    const [cameraRes, deviceRes, areaRes] = await Promise.all([
      cameraApi.list(),
      deviceApi.list(),
      areaApi.list(),
    ])
    cameras.value = cameraRes
    devices.value = deviceRes
    areas.value = areaRes
    camerasLoaded.value = true
  } catch (error) {
    console.error(error)
  } finally {
    loadingCameras.value = false
  }
}

async function fetchRecords() {
  if (allRecordsLoaded.value) return // Prevent duplicate fetches
  try {
    loadingRecords.value = true
    // Fetch a reasonable initial batch (not all records)
    const res = await videoRecordApi.list({
      pageNo: 1,
      pageSize: 500, // Fetch 500 records initially for client-side filtering
    })
    allRecords.value = res.records || []
    allRecordsLoaded.value = true
  } catch (error) {
    console.error(error)
  } finally {
    loadingRecords.value = false
  }
}

async function toggleRecording(camera: Camera) {
  try {
    const currentState = recordingStates.value.get(camera.id) ?? camera.recordingEnabled ?? 0
    const newState = currentState === 1 ? 0 : 1
    
    console.log('Toggle recording:', camera.id, 'current:', currentState, 'new:', newState)
    
    // Update local state immediately for better UX
    recordingStates.value.set(camera.id, newState)
    
    if (newState === 1) {
      await videoRecordApi.startRecording(camera.id)
      ElMessage.success('已开始录制')
    } else {
      await videoRecordApi.stopRecording(camera.id)
      ElMessage.success('已停止录制')
    }
    
    // Don't refresh immediately to prevent UI flickering
    // The state will sync on next manual refresh or page reload
  } catch (error: any) {
    console.error(error)
    const errorMsg = error?.response?.data?.message || error?.message || '操作失败'
    ElMessage.error(errorMsg)
    // Revert state on error
    recordingStates.value.delete(camera.id)
  }
}

async function fetchConfig() {
  try {
    const config = await recordingConfigApi.getConfig()
    recordingConfig.value = config
    configForm.value.segmentDuration = config.segmentDuration
    configForm.value.saveDirectory = config.saveDirectory
  } catch (error) {
    console.error('Failed to fetch recording config:', error)
    // Don't show error message on startup, just log it
    // ElMessage.error('获取录制配置失败')
  }
}

async function saveConfig() {
  try {
    await recordingConfigApi.updateConfig({
      id: recordingConfig.value?.id || 1,
      segmentDuration: configForm.value.segmentDuration,
      saveDirectory: configForm.value.saveDirectory,
      createdAt: recordingConfig.value?.createdAt || '',
      updatedAt: recordingConfig.value?.updatedAt || ''
    })
    ElMessage.success('录制配置已更新')
    configDialogVisible.value = false
    await fetchConfig()
  } catch (error: any) {
    console.error(error)
    const errorMsg = error?.response?.data?.message || error?.message || '更新配置失败'
    ElMessage.error(errorMsg)
  }
}

onMounted(() => {
  fetchCameras()
  fetchRecords()
  fetchConfig()
})

// Live preview functions
function setVideoRef(rtspUrl: string, el: any) {
  if (el) {
    videoRefs.value.set(rtspUrl, el)
  }
}

function getProxyUrl(rtspUrl: string) {
  return proxyUrls.value.get(rtspUrl)
}

async function fetchProxyUrl(camera: Camera) {
  if (!camera.rtspUrl || getProxyUrl(camera.rtspUrl)) return
  
  loadingStates.value.set(camera.rtspUrl, true)
  errorStates.value.set(camera.rtspUrl, false)
  
  try {
    const axios = (await import('axios')).default
    const response = await axios.get(`/api/stream-mapping?rtspUrl=${encodeURIComponent(camera.rtspUrl)}`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    })
    console.log('Proxy URL response:', response.data)
    if (response.data && response.data.data && response.data.data.proxyUrl) {
      proxyUrls.value.set(camera.rtspUrl, response.data.data.proxyUrl)
      // Player initialization is handled by the watch on proxyUrls
    } else {
      console.error('No proxyUrl in response:', response.data)
      errorStates.value.set(camera.rtspUrl, true)
    }
  } catch (error) {
    console.error('Failed to fetch proxy URL', error)
    errorStates.value.set(camera.rtspUrl, true)
  } finally {
    loadingStates.value.set(camera.rtspUrl, false)
  }
}

function createFlvPlayer(videoElement: HTMLVideoElement, url: string, rtspUrl: string) {
  if (/\.mp4(\?|$)/i.test(url)) {
    videoElement.src = url
    videoElement.load()
    videoElement.play().catch(err => console.error('Play error:', err))
    return
  }
  
  const flvjs = (window as any).flvjs
  if (flvjs && flvjs.isSupported()) {
    const flvPlayer = flvjs.createPlayer({
      type: 'flv',
      url: url,
      isLive: true,
      cors: true
    })
    flvPlayer.attachMediaElement(videoElement)
    flvPlayer.load()
    flvPlayers.value.set(rtspUrl, flvPlayer)
    flvPlayer.play().catch(err => console.error('Play error:', err))
  }
}

function selectCamera(camera: Camera) {
  selectedCamera.value = camera
  fetchProxyUrl(camera)
}

function closePreview() {
  if (selectedCamera.value) {
    const rtspUrl = selectedCamera.value.rtspUrl
    destroyFlvPlayer(rtspUrl)
    proxyUrls.value.delete(rtspUrl)
    videoRefs.value.delete(rtspUrl)
    loadingStates.value.delete(rtspUrl)
    errorStates.value.delete(rtspUrl)
  }
  selectedCamera.value = null
}

// Watch for video element mount after proxy URL is set, then initialize player
watch([() => selectedCamera.value, () => selectedCamera.value ? proxyUrls.value.get(selectedCamera.value.rtspUrl) : null], () => {
  if (!selectedCamera.value) return
  if (proxyUrls.value.has(selectedCamera.value.rtspUrl)) {
    // Wait for next tick so the video element is rendered
    nextTick(() => {
      if (!selectedCamera.value) return
      const videoElement = videoRefs.value.get(selectedCamera.value.rtspUrl)
      const proxyUrl = proxyUrls.value.get(selectedCamera.value.rtspUrl)
      if (videoElement && proxyUrl) {
        createFlvPlayer(videoElement, proxyUrl, selectedCamera.value.rtspUrl)
      }
    })
  }
})

function destroyFlvPlayer(rtspUrl: string) {
  const player = flvPlayers.value.get(rtspUrl)
  if (player) {
    player.pause()
    player.unload()
    player.detachMediaElement()
    player.destroy()
    flvPlayers.value.delete(rtspUrl)
  }
}
</script>

<template>
  <div class="wrap">
    <!-- Camera Recording Control -->
    <el-card shadow="never">
      <template #header>
        <div class="section-header">
          <div class="section-title">摄像头录制控制</div>
          <el-button size="small" @click="configDialogVisible = true">录制配置</el-button>
        </div>
      </template>
      <div v-loading="loadingCameras" class="camera-grid">
        <el-card
          v-for="camera in cameraList"
          :key="camera.id"
          shadow="hover"
          class="camera-card"
          :class="{ 'recording': camera.recordingEnabled === 1, 'selected': selectedCamera?.id === camera.id }"
          @click="selectCamera(camera)"
        >
          <div class="camera-info">
            <div class="camera-header">
              <div class="camera-name">{{ camera.deviceName }}</div>
              <el-tag 
                :type="camera.recordingEnabled === 1 ? 'success' : 'info'" 
                size="small"
                class="status-tag"
              >
                <el-icon style="margin-right: 4px">
                  <CircleCheck v-if="camera.recordingEnabled === 1" />
                  <VideoPause v-else />
                </el-icon>
                {{ camera.recordingEnabled === 1 ? '录制中' : '未录制' }}
              </el-tag>
            </div>
            <div class="camera-meta">
              <span>区域：{{ camera.areaName }}</span>
              <span>通道：{{ camera.channelNo }}</span>
            </div>
          </div>
          <div class="camera-action">
            <el-switch
              :model-value="camera.recordingEnabled === 1"
              :active-value="true"
              :inactive-value="false"
              @change="(val) => toggleRecording(camera)"
            />
          </div>
        </el-card>
      </div>
    </el-card>

    <!-- Live Preview -->
    <el-card shadow="never" v-if="selectedCamera">
      <template #header>
        <div class="section-header">
          <div class="section-title">
            实时预览 - {{ selectedCamera.deviceName }}
            <el-tag size="small" type="info" style="margin-left: 8px">
              {{ selectedCamera.recordingEnabled === 1 ? '录制中' : '未录制' }}
            </el-tag>
          </div>
          <el-button size="small" @click="closePreview">关闭预览</el-button>
        </div>
      </template>
      <div class="video-preview">
        <div class="watermark">LIVE</div>
        <video
          v-if="getProxyUrl(selectedCamera?.rtspUrl)"
          :ref="(el) => selectedCamera && setVideoRef(selectedCamera.rtspUrl, el)"
          autoplay
          muted
          playsinline
          class="video-player"
        />
        <div v-else-if="loadingStates.get(selectedCamera.rtspUrl)" class="video-loading">
          <el-icon class="is-loading" :size="40"><VideoPlay /></el-icon>
          <span>加载中...</span>
        </div>
        <div v-else-if="errorStates.get(selectedCamera.rtspUrl)" class="video-error">
          <el-icon :size="40"><CircleClose /></el-icon>
          <span>无信号</span>
        </div>
        <div v-else class="video-loading">
          <el-icon class="is-loading" :size="40"><VideoPlay /></el-icon>
          <span>连接中...</span>
        </div>
      </div>
    </el-card>

    <!-- Video Playback -->
    <el-card shadow="never">
      <div class="toolbar">
        <el-select v-model="selectedCameraId" placeholder="选择摄像头" style="width: 280px" clearable>
          <el-option
            v-for="c in cameraList"
            :key="c.id"
            :label="`${c.deviceName}（${c.id}）`"
            :value="c.id"
          />
        </el-select>

        <el-date-picker
          v-model="range"
          type="datetimerange"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          style="width: 420px"
        />

        <el-input v-model="keyword" placeholder="搜索记录ID / 文件路径" clearable style="max-width: 220px" />
        <div class="spacer" />
        <el-button type="primary" @click="fetchRecords">刷新记录</el-button>
      </div>
    </el-card>

    <div class="content">
      <el-card shadow="never" class="player">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">
              回放播放器
              <el-tag v-if="selectedClip" size="small" type="success" style="margin-left: 8px">
                {{ selectedClip.cameraName }}
              </el-tag>
            </div>
            <el-tag size="small" type="info">区域：{{ app.currentArea }}</el-tag>
          </div>
        </template>
        <div class="video">
          <div v-loading="loadingVideo" style="width: 100%; height: 100%; position: relative;">
            <video
              v-if="selectedClip"
              ref="videoPlayerRef"
              controls
              style="width: 100%; height: 100%; object-fit: contain;"
            >
              您的浏览器不支持视频播放
            </video>
            <div v-else class="hint">
              请从下方列表选择一条录制记录开始回放
            </div>
          </div>
        </div>
        <div class="player-actions" v-if="selectedClip">
          <el-button @click="downloadVideo(selectedClip.filePath)">下载视频</el-button>
          <el-button @click="deleteVideo(selectedClip.recordId)" type="danger">删除记录</el-button>
        </div>
      </el-card>

      <el-card shadow="never" class="list">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">检索结果（{{ clips.length }}）</div>
            <div class="muted">显示实际录制记录</div>
          </div>
        </template>
        <div v-loading="loadingRecords">
          <el-table :data="clips" size="small" style="width: 100%" height="420" @row-click="onRowClick">
          <el-table-column prop="id" label="记录ID" width="120" />
          <el-table-column prop="cameraName" label="摄像头" width="150" />
          <el-table-column prop="start" label="开始时间" width="170" />
          <el-table-column prop="end" label="结束时间" width="170" />
          <el-table-column prop="type" label="状态" width="80">
            <template #default="{ row }">
              <el-tag :type="row.type === '已完成' ? 'success' : 'warning'" size="small">
                {{ row.type }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="size" label="文件大小" width="100" />
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button link type="primary" @click.stop="play(row.id)">播放</el-button>
              <el-button link @click.stop="downloadVideo(row.filePath)">下载</el-button>
            </template>
          </el-table-column>
        </el-table>
        </div>
        <div class="pagination">
          <el-pagination
            v-model:current-page="currentPage"
            v-model:page-size="pageSize"
            :total="total"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next"
          />
        </div>
      </el-card>
    </div>

    <!-- Recording Configuration Dialog -->
    <el-dialog v-model="configDialogVisible" title="录制配置" width="500px">
      <el-form :model="configForm" label-width="120px">
        <el-form-item label="分段时长（分钟）">
          <el-input-number v-model="configForm.segmentDuration" :min="1" :max="120" />
          <div class="form-tip">每个视频片段的录制时长，默认10分钟</div>
        </el-form-item>
        <el-form-item label="保存目录">
          <el-input v-model="configForm.saveDirectory" placeholder="/var/recordings" />
          <div class="form-tip">录制文件保存的目录路径</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="configDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveConfig">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.spacer {
  flex: 1;
}
.content {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  gap: 14px;
  align-items: start;
}
.player .video {
  height: 360px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: radial-gradient(85% 85% at 20% 20%, rgba(34, 197, 94, 0.18), rgba(0, 0, 0, 0.4));
  position: relative;
  overflow: hidden;
}
.watermark {
  position: absolute;
  top: 10px;
  left: 10px;
  font-size: 12px;
  opacity: 0.85;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.hint {
  position: absolute;
  bottom: 10px;
  left: 10px;
  right: 10px;
  font-size: 12px;
  opacity: 0.7;
}
.player-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
  justify-content: flex-end;
}
.panel-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
.panel-title {
  font-weight: 800;
}
.muted {
  font-size: 12px;
  opacity: 0.65;
}
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.section-title {
  font-size: 16px;
  font-weight: 600;
}
.camera-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
.camera-card {
  padding: 16px;
}
.camera-info {
  margin-bottom: 12px;
}
.camera-name {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}
.camera-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.camera-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.camera-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.status-tag {
  display: flex;
  align-items: center;
}
.camera-card.recording {
  border: 1px solid rgba(103, 194, 58, 0.3);
  background: linear-gradient(135deg, rgba(103, 194, 58, 0.1), rgba(0, 0, 0, 0.4));
}
.camera-card.selected {
  border: 1px solid rgba(64, 158, 255, 0.5);
  background: linear-gradient(135deg, rgba(64, 158, 255, 0.15), rgba(0, 0, 0, 0.4));
}
.video-preview {
  height: 400px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: radial-gradient(85% 85% at 20% 20%, rgba(34, 197, 94, 0.18), rgba(0, 0, 0, 0.4));
  position: relative;
  overflow: hidden;
}
.video-preview .video-player {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
}
.video-loading,
.video-error {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgba(0, 0, 0, 0.5);
  color: rgba(255, 255, 255, 0.8);
  font-size: 14px;
}
.video-error {
  background: rgba(220, 38, 38, 0.2);
  color: rgba(248, 113, 113, 0.9);
}
.form-tip {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
  margin-top: 4px;
}
.pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
@media (max-width: 1200px) {
  .content {
    grid-template-columns: 1fr;
  }
}
</style>
