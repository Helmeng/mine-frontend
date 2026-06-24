<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { Loading, VideoCamera } from '@element-plus/icons-vue'
import { useAppStore } from '../stores/app'
import { deviceApi, cameraApi, areaApi, violationEventApi } from '../api'
import type { Device, Camera, ViolationEvent, Area } from '../types'
import request from '../utils/request'
import flvjs from 'flv.js'

const app = useAppStore()

const loading = ref(false)
const devices = ref<Device[]>([])
const cameras = ref<Camera[]>([])
const alarms = ref<ViolationEvent[]>([])
const areas = ref<Area[]>([])
const currentAreaId = ref<number | null>(null)
const keyword = ref('')
const showOnlyOnline = ref(true)
const proxyUrls = ref<Map<string, string>>(new Map())
const videoRefs = ref<Map<string, HTMLVideoElement>>(new Map())
const flvPlayers = ref<Map<string, any>>(new Map())
const playStates = ref<Map<string, boolean>>(new Map())
const loadingStates = ref<Map<string, boolean>>(new Map())
const errorStates = ref<Map<string, boolean>>(new Map())
const detailVisible = ref(false)
const detailItem = ref<any>(null)

const list = computed(() => {
  // join device and camera data
  const cameraDevices = devices.value.filter(d => d.deviceType === '摄像头')
  const result = cameraDevices.map(device => {
    const cam = cameras.value.find(c => c.deviceId === device.id)
    const area = areas.value.find(a => a.id === device.areaId)
    return {
      id: `CAM-${device.id}`,
      name: device.name,
      device,
      camera: cam || null,
      rtspUrl: cam?.rtspUrl || '',
      status: device.onlineStatus === 1 ? '在线' : '离线',
      areaId: device.areaId,
      areaName: area?.name || '未分配区域',
      installLocation: device.installLocation || '未指定',
      lastHeartbeatAt: device.lastHeartbeat || '-',
      channelNo: cam?.channelNo || 1,
      codec: cam?.codec || 'H264',
      sn: device.sn,
      createdAt: device.createdAt,
    }
  })
  return result
    .filter((c) => (currentAreaId.value ? c.areaId === currentAreaId.value : true))
    .filter((c) => (showOnlyOnline.value ? c.status === '在线' : true))
    .filter((c) => (keyword.value ? c.name.includes(keyword.value) || c.id.includes(keyword.value) : true))
})

async function fetchData() {
  loading.value = true
  try {
    const [deviceRes, cameraRes, areaRes, alarmRes] = await Promise.all([
      deviceApi.list(),
      cameraApi.list(),
      areaApi.list(),
      violationEventApi.page({ pageNo: 1, pageSize: 20 }),
    ])
    devices.value = deviceRes
    cameras.value = cameraRes
    areas.value = areaRes
    alarms.value = alarmRes.records

    // Fetch proxy URLs for all cameras in parallel
    console.log('Fetching proxy URLs for', cameras.value.length, 'cameras')
    cameras.value
      .filter(cam => cam.rtspUrl)
      .forEach(async (cam) => {
        // Set loading state before fetch
        loadingStates.value.set(cam.rtspUrl, true)
        errorStates.value.set(cam.rtspUrl, false)
        
        try {
          const response = await request.get(`/stream-mapping?rtspUrl=${encodeURIComponent(cam.rtspUrl)}`)
          if (response && response.proxyUrl) {
            proxyUrls.value.set(cam.rtspUrl, response.proxyUrl)
            console.log(`Stored proxy URL for ${cam.rtspUrl}`)
            // Initialize player immediately when proxy URL is available
            nextTick(() => {
              const videoElement = videoRefs.value.get(cam.rtspUrl)
              if (videoElement) {
                createFlvPlayer(videoElement, response.proxyUrl, cam.rtspUrl)
              }
            })
          } else {
            // No proxy URL found, clear loading state
            loadingStates.value.set(cam.rtspUrl, false)
          }
        } catch (error: any) {
          console.error(`Failed to fetch proxy URL for ${cam.rtspUrl}`)
          loadingStates.value.set(cam.rtspUrl, false)
          errorStates.value.set(cam.rtspUrl, true)
        }
      })
    console.log('Finished initiating proxy URL fetches')
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function getProxyUrl(rtspUrl: string): string {
  return proxyUrls.value.get(rtspUrl) || ''
}

function isPlaying(rtspUrl: string): boolean {
  const videoElement = videoRefs.value.get(rtspUrl)
  return videoElement ? !videoElement.paused : false
}

function togglePlay(rtspUrl: string) {
  const videoElement = videoRefs.value.get(rtspUrl)
  if (videoElement) {
    if (videoElement.paused) {
      videoElement.play()
    } else {
      videoElement.pause()
    }
  }
}

function toggleFullscreen(rtspUrl: string) {
  const videoElement = videoRefs.value.get(rtspUrl)
  if (videoElement) {
    if (document.fullscreenElement) {
      document.exitFullscreen()
    } else {
      videoElement.requestFullscreen()
    }
  }
}

function showDetails(item: any) {
  detailItem.value = item
  detailVisible.value = true
}

function copyText(text: string) {
  navigator.clipboard.writeText(text).then(() => {
    ElMessage.success('已复制到剪贴板')
  }).catch(() => {
    ElMessage.error('复制失败')
  })
}

function setVideoRef(rtspUrl: string, el: any) {
  if (el) {
    console.log(`Setting video ref for ${rtspUrl}`)
    videoRefs.value.set(rtspUrl, el)
  }
}

function createFlvPlayer(videoElement: HTMLVideoElement, url: string, rtspUrl: string) {
  // Destroy existing player if any
  destroyFlvPlayer(rtspUrl)

  console.log(`Creating FLV player for ${rtspUrl} with URL: ${url}`)

  // Set loading state
  loadingStates.value.set(rtspUrl, true)
  errorStates.value.set(rtspUrl, false)

  // ZLM currently returns .live.mp4; this should use native video playback
  if (/\.mp4(\?|$)/i.test(url)) {
    videoElement.src = url
    videoElement.load()
    
    // Handle loading and playing states
    const handleCanPlay = () => {
      console.log(`Video can play for ${rtspUrl}`)
      loadingStates.value.set(rtspUrl, false)
      errorStates.value.set(rtspUrl, false)
      videoElement.removeEventListener('canplay', handleCanPlay)
      videoElement.removeEventListener('loadeddata', handleLoadedData)
      videoElement.removeEventListener('error', handleError)
    }
    
    const handleLoadedData = () => {
      console.log(`Video loaded data for ${rtspUrl}`)
      loadingStates.value.set(rtspUrl, false)
    }
    
    const handleError = (e: Event) => {
      console.error('Video load error:', e)
      loadingStates.value.set(rtspUrl, false)
      errorStates.value.set(rtspUrl, true)
      videoElement.removeEventListener('canplay', handleCanPlay)
      videoElement.removeEventListener('loadeddata', handleLoadedData)
      videoElement.removeEventListener('error', handleError)
    }
    
    videoElement.addEventListener('canplay', handleCanPlay)
    videoElement.addEventListener('loadeddata', handleLoadedData)
    videoElement.addEventListener('error', handleError)
    
    videoElement.play().catch(err => {
      console.error('Native video play error:', err)
      // Don't set error state immediately, play might fail due to autoplay policy
      if (err.name !== 'NotAllowedError') {
        loadingStates.value.set(rtspUrl, false)
        errorStates.value.set(rtspUrl, true)
      }
    })
    console.log(`Native video playback started for ${rtspUrl}`)
    return
  }

  if (flvjs.isSupported()) {
    const playbackUrl = url
    console.log(`Using playback URL: ${playbackUrl}`)

    const flvPlayer = flvjs.createPlayer({
      type: 'flv',
      url: playbackUrl,
      isLive: true,
      cors: true
    })
    flvPlayer.attachMediaElement(videoElement)
    flvPlayer.load()
    flvPlayers.value.set(rtspUrl, flvPlayer)
    
    // Handle loading and error states
    flvPlayer.on(flvjs.Events.ERROR, (errorType, errorDetail, errorInfo) => {
      console.error('FLV player error:', errorType, errorDetail)
      loadingStates.value.set(rtspUrl, false)
      errorStates.value.set(rtspUrl, true)
    })
    
    // METADATA_ARRIVED: 直播流收到第一帧即关闭加载中
    flvPlayer.on(flvjs.Events.METADATA_ARRIVED, () => {
      loadingStates.value.set(rtspUrl, false)
    })

    flvPlayer.on(flvjs.Events.LOADING_COMPLETE, () => {
      loadingStates.value.set(rtspUrl, false)
    })
    
    flvPlayer.play().catch(err => {
      console.error('Play error:', err)
      loadingStates.value.set(rtspUrl, false)
      errorStates.value.set(rtspUrl, true)
    })
    console.log(`FLV player created and started for ${rtspUrl}`)
  } else {
    console.error('FLV.js is not supported')
    loadingStates.value.set(rtspUrl, false)
    errorStates.value.set(rtspUrl, true)
  }
}

function destroyFlvPlayer(rtspUrl: string) {
  const videoElement = videoRefs.value.get(rtspUrl)
  if (videoElement) {
    videoElement.pause()
    videoElement.removeAttribute('src')
    videoElement.load()
  }

  const player = flvPlayers.value.get(rtspUrl)
  if (player) {
    player.pause()
    player.unload()
    player.detachMediaElement()
    player.destroy()
    flvPlayers.value.delete(rtspUrl)
  }
  
  // Clear loading and error states
  loadingStates.value.delete(rtspUrl)
  errorStates.value.delete(rtspUrl)
}

function initializePlayers() {
  console.log('Initializing players...')
  console.log('Video refs:', videoRefs.value.size)
  console.log('Proxy URLs:', proxyUrls.value.size)
  console.log('List items:', list.value.length)
  
  nextTick(() => {
    const currentRtspUrls = new Set(list.value.map(item => item.rtspUrl))
    
    // Destroy players for items no longer in the list
    flvPlayers.value.forEach((player, rtspUrl) => {
      if (!currentRtspUrls.has(rtspUrl)) {
        destroyFlvPlayer(rtspUrl)
      }
    })
    
    // Create players for new items only
    list.value.forEach(item => {
      const proxyUrl = getProxyUrl(item.rtspUrl)
      const videoElement = videoRefs.value.get(item.rtspUrl)
      const existingPlayer = flvPlayers.value.get(item.rtspUrl)
      
      // Only create player if it doesn't exist yet
      if (proxyUrl && videoElement && !existingPlayer) {
        createFlvPlayer(videoElement, proxyUrl, item.rtspUrl)
      }
    })
  })
}

onMounted(() => {
  fetchData()
})

onBeforeUnmount(() => {
  // Destroy all players
  flvPlayers.value.forEach((player, rtspUrl) => {
    destroyFlvPlayer(rtspUrl)
  })
})

// Watch for list changes and update players
watch(list, () => {
  initializePlayers()
}, { deep: true })
</script>

<template>
  <div class="wrap">
    <el-card shadow="never">
      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索摄像头名称 / ID" clearable style="max-width: 320px" />
        <div class="spacer" />
        <el-select v-model="currentAreaId" placeholder="全部区域" clearable style="width: 140px">
          <el-option label="全部区域" :value="null" />
          <el-option v-for="item in areas" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
        <el-switch v-model="showOnlyOnline" active-text="仅看在线" inactive-text="全部" />
      </div>
    </el-card>

    <div
      class="grid"
      v-loading="loading"
      element-loading-background="rgba(9, 19, 40, 0.55)"
    >
      <el-card
        v-for="c in list"
        :key="c.id"
        shadow="never"
        class="tile"
      >
        <div class="tile-top">
          <div class="title">{{ c.name }}</div>
          <el-tag size="small" :type="c.status === '在线' ? 'success' : 'danger'">
            {{ c.status }}
          </el-tag>
        </div>
        <div class="video">
          <div class="watermark">LIVE</div>
          <video
            v-if="getProxyUrl(c.rtspUrl)"
            :ref="(el) => setVideoRef(c.rtspUrl, el)"
            autoplay
            muted
            playsinline
            class="video-player"
            @click="togglePlay(c.rtspUrl)"
          />
          <div v-if="loadingStates.get(c.rtspUrl)" class="video-loading">
            <el-icon class="is-loading" :size="40"><Loading /></el-icon>
            <span>加载中...</span>
          </div>
          <div v-if="errorStates.get(c.rtspUrl)" class="video-error">
            <el-icon :size="40"><VideoCamera /></el-icon>
            <span>无信号</span>
          </div>
          <div v-else-if="c.rtspUrl && !getProxyUrl(c.rtspUrl) && !loadingStates.get(c.rtspUrl)" class="hint">RTSP: {{ c.rtspUrl }}</div>
          <div v-else-if="!c.rtspUrl" class="hint">未配置RTSP地址</div>
          <div v-if="getProxyUrl(c.rtspUrl) && !errorStates.get(c.rtspUrl)" class="video-controls">
            <el-button type="primary" size="small" @click="togglePlay(c.rtspUrl)">
              {{ isPlaying(c.rtspUrl) ? '暂停' : '播放' }}
            </el-button>
            <el-button type="primary" size="small" @click="toggleFullscreen(c.rtspUrl)">全屏</el-button>
          </div>
        </div>
        <div class="tile-bottom">
          <el-tag size="small" type="primary" class="detail-tag" @click="showDetails(c)">详情</el-tag>
        </div>
      </el-card>
    </div>
  </div>

  <!-- Details Dialog -->
  <el-dialog v-model="detailVisible" title="摄像头详情" width="480px" class="detail-dialog">
    <div v-if="detailItem" class="detail-content">
      <div class="detail-section">
        <div class="section-title">基本信息</div>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">名称</span>
            <span class="detail-value">{{ detailItem.name }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">设备编号</span>
            <span class="detail-value">{{ detailItem.sn }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">状态</span>
            <el-tag size="small" :type="detailItem.status === '在线' ? 'success' : 'danger'">
              {{ detailItem.status }}
            </el-tag>
          </div>
          <div class="detail-item">
            <span class="detail-label">通道号</span>
            <span class="detail-value">CH:{{ detailItem.channelNo }}</span>
          </div>
        </div>
      </div>
      
      <div class="detail-section">
        <div class="section-title">位置信息</div>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">所属区域</span>
            <span class="detail-value">{{ detailItem.areaName }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">安装位置</span>
            <span class="detail-value">{{ detailItem.installLocation }}</span>
          </div>
        </div>
      </div>
      
      <div class="detail-section">
        <div class="section-title">技术参数</div>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">编码格式</span>
            <span class="detail-value">{{ detailItem.codec }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">心跳时间</span>
            <span class="detail-value time">{{ detailItem.lastHeartbeatAt }}</span>
          </div>
        </div>
      </div>
      
      <div class="detail-section" v-if="detailItem.rtspUrl || getProxyUrl(detailItem.rtspUrl)">
        <div class="section-title">流媒体</div>
        <div class="detail-urls">
          <div v-if="detailItem.rtspUrl" class="url-item">
            <span class="url-label">RTSP:</span>
            <el-input :model-value="detailItem.rtspUrl" readonly size="small" class="url-input">
              <template #suffix>
                <el-button link type="primary" @click="copyText(detailItem.rtspUrl)">复制</el-button>
              </template>
            </el-input>
          </div>
          <div v-if="getProxyUrl(detailItem.rtspUrl)" class="url-item">
            <span class="url-label">HTTP-FLV:</span>
            <el-input :model-value="getProxyUrl(detailItem.rtspUrl)" readonly size="small" class="url-input">
              <template #suffix>
                <el-button link type="primary" @click="copyText(getProxyUrl(detailItem.rtspUrl))">复制</el-button>
              </template>
            </el-input>
          </div>
        </div>
      </div>
    </div>
  </el-dialog>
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
}
.spacer {
  flex: 1;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.tile {
  transition: transform 0.12s ease, border-color 0.12s ease;
  border-color: rgba(255, 255, 255, 0.08);
}
.tile:hover {
  transform: translateY(-2px);
  border-color: rgba(22, 119, 255, 0.35);
}
.tile-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.title {
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.video {
  height: 150px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: radial-gradient(80% 80% at 20% 20%, rgba(22, 119, 255, 0.22), rgba(0, 0, 0, 0.35));
  position: relative;
  overflow: hidden;
}
.video-player {
  width: 100%;
  height: 100%;
  object-fit: cover;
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
.watermark {
  position: absolute;
  top: 10px;
  left: 10px;
  font-size: 12px;
  opacity: 0.85;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.10);
}
.hint {
  position: absolute;
  bottom: 10px;
  left: 10px;
  right: 10px;
  font-size: 12px;
  opacity: 0.7;
}
.tile-bottom {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.detail-tag {
  cursor: pointer;
}
.video-controls {
  position: absolute;
  bottom: 10px;
  left: 10px;
  right: 10px;
  display: flex;
  gap: 8px;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s;
}
.video:hover .video-controls {
  opacity: 1;
}
.detail-content {
  padding: 8px 0;
}
.detail-section {
  margin-bottom: 20px;
}
.detail-section:last-child {
  margin-bottom: 0;
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px 16px;
}
.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.detail-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.detail-value {
  font-size: 13px;
  color: var(--el-text-color-primary);
  font-weight: 500;
}
.detail-value.time {
  font-family: monospace;
  font-size: 12px;
}
.detail-urls {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.url-item {
  display: flex;
  align-items: center;
  gap: 8px;
}
.url-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 70px;
  flex-shrink: 0;
}
.url-input {
  flex: 1;
}
.url-input :deep(.el-input__inner) {
  font-family: monospace;
  font-size: 12px;
}
.meta {
  font-size: 12px;
  opacity: 0.65;
  white-space: nowrap;
}
.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
@media (max-width: 1200px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 860px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>

