<script setup lang="ts">
import { computed, onMounted, ref, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { videoRecordApi, cameraApi, deviceApi, areaApi } from '../api'
import type { VideoRecord, Camera, Device, Area } from '../types'

const loading = ref(false)
const cameras = ref<Camera[]>([])
const devices = ref<Device[]>([])
const areas = ref<Area[]>([])
const records = ref<VideoRecord[]>([])
const selectedCameraId = ref<number | null>(null)

const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)

const startTime = ref('')
const endTime = ref('')

const playbackDialogVisible = ref(false)
const playbackRecord = ref<VideoRecord | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)

const cameraList = computed(() => {
  return cameras.value.map(camera => {
    const device = devices.value.find(d => d.id === camera.deviceId)
    const area = areas.value.find(a => a.id === device?.areaId)
    // Check if camera has active recording
    const activeRecording = records.value.find(r => 
      r.cameraId === camera.id && r.recordingEnabled === 1 && r.status === 0
    )
    return {
      ...camera,
      deviceName: device?.name || '未知设备',
      areaName: area?.name || '未知区域',
      recordingEnabled: activeRecording ? 1 : 0,
    }
  })
})

async function fetchCameras() {
  try {
    const [cameraRes, deviceRes, areaRes] = await Promise.all([
      cameraApi.list(),
      deviceApi.list(),
      areaApi.list(),
    ])
    cameras.value = cameraRes
    devices.value = deviceRes
    areas.value = areaRes
  } catch (error) {
    console.error(error)
  }
}

async function fetchRecords() {
  loading.value = true
  try {
    let res
    if (selectedCameraId.value) {
      res = await videoRecordApi.getByCamera(selectedCameraId.value, {
        pageNo: currentPage.value,
        pageSize: pageSize.value,
      })
    } else if (startTime.value && endTime.value) {
      res = await videoRecordApi.getByTimeRange({
        startTime: startTime.value,
        endTime: endTime.value,
        pageNo: currentPage.value,
        pageSize: pageSize.value,
      })
    } else {
      // If no filter, get all records (need to implement this in backend)
      res = await videoRecordApi.getByCamera(0, {
        pageNo: currentPage.value,
        pageSize: pageSize.value,
      })
    }
    records.value = res.records || []
    total.value = res.total || 0
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

async function toggleRecording(camera: Camera) {
  try {
    if (camera.recordingEnabled === 1) {
      // Stop recording
      await videoRecordApi.stopRecording(camera.id)
      ElMessage.success('已停止录制')
    } else {
      // Start recording
      await videoRecordApi.startRecording(camera.id)
      ElMessage.success('已开始录制')
    }
    
    // Refresh camera list to get latest recording status
    await fetchCameras()
    await fetchRecords()
  } catch (error: any) {
    console.error(error)
    const errorMsg = error?.response?.data?.message || error?.message || '操作失败'
    ElMessage.error(errorMsg)
    // Revert the toggle state on error
    camera.recordingEnabled = camera.recordingEnabled === 1 ? 0 : 1
  }
}

async function deleteRecord(record: VideoRecord) {
  try {
    await ElMessageBox.confirm(
      `确定要删除录制记录吗？此操作不可恢复`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' }
    )
    await videoRecordApi.delete(record.id)
    ElMessage.success('删除成功')
    fetchRecords()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error('删除失败')
    }
  }
}

function playRecord(record: VideoRecord) {
  playbackRecord.value = record
  playbackDialogVisible.value = true
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) {
    return `${hours}小时${minutes}分${secs}秒`
  } else if (minutes > 0) {
    return `${minutes}分${secs}秒`
  } else {
    return `${secs}秒`
  }
}

function formatDateTime(value: string): string {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 19)
}

function getStatusText(status: number): string {
  const map: Record<number, string> = { 0: '录制中', 1: '已完成', 2: '已删除' }
  return map[status] || '未知'
}

function getStatusType(status: number): string {
  const map: Record<number, string> = { 0: 'warning', 1: 'success', 2: 'info' }
  return map[status] || 'info'
}

function handlePageChange(page: number) {
  currentPage.value = page
  fetchRecords()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  currentPage.value = 1
  fetchRecords()
}

function handleSearch() {
  currentPage.value = 1
  fetchRecords()
}

function handleReset() {
  selectedCameraId.value = null
  startTime.value = ''
  endTime.value = ''
  currentPage.value = 1
  fetchRecords()
}

onMounted(() => {
  fetchCameras()
  fetchRecords()
})
</script>

<template>
  <div class="page-wrap">
    <!-- Camera Recording Control Section -->
    <el-card shadow="never" class="camera-section">
      <template #header>
        <div class="section-header">
          <div class="section-title">摄像头录制控制</div>
        </div>
      </template>
      <div class="camera-grid">
        <el-card
          v-for="camera in cameraList"
          :key="camera.id"
          shadow="hover"
          class="camera-card"
        >
          <div class="camera-info">
            <div class="camera-name">{{ camera.deviceName }}</div>
            <div class="camera-meta">
              <span>区域：{{ camera.areaName }}</span>
              <span>通道：{{ camera.channelNo }}</span>
            </div>
          </div>
          <div class="camera-action">
            <el-switch
              v-model="camera.recordingEnabled"
              :active-value="1"
              :inactive-value="0"
              active-text="录制中"
              inactive-text="未录制"
              @change="toggleRecording(camera)"
            />
          </div>
        </el-card>
      </div>
    </el-card>

    <!-- Video Records Section -->
    <el-card shadow="never" class="records-section">
      <template #header>
        <div class="section-header">
          <div class="section-title">录制记录</div>
        </div>
      </template>
      
      <!-- Search Filters -->
      <div class="filter-bar">
        <el-select v-model="selectedCameraId" placeholder="选择摄像头" clearable style="width: 200px">
          <el-option
            v-for="camera in cameraList"
            :key="camera.id"
            :label="camera.deviceName"
            :value="camera.id"
          />
        </el-select>
        <el-date-picker
          v-model="startTime"
          type="datetime"
          placeholder="开始时间"
          style="width: 200px"
        />
        <el-date-picker
          v-model="endTime"
          type="datetime"
          placeholder="结束时间"
          style="width: 200px"
        />
        <el-button type="primary" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>

      <!-- Records Table -->
      <el-table :data="records" v-loading="loading" stripe style="width: 100%">
        <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
        <el-table-column label="摄像头" width="150">
          <template #default="{ row }">
            {{ cameraList.find(c => c.id === row.cameraId)?.deviceName || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="分段" width="80" prop="segmentIndex" />
        <el-table-column label="开始时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.startTime) }}
          </template>
        </el-table-column>
        <el-table-column label="结束时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.endTime) }}
          </template>
        </el-table-column>
        <el-table-column label="时长" width="100">
          <template #default="{ row }">
            {{ formatDuration(row.durationSeconds) }}
          </template>
        </el-table-column>
        <el-table-column label="文件大小" width="100">
          <template #default="{ row }">
            {{ formatFileSize(row.fileSize) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="getStatusType(row.status)">
              {{ getStatusText(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="playRecord(row)" :disabled="row.status !== 1">
              播放
            </el-button>
            <el-button link type="danger" size="small" @click="deleteRecord(row)" :disabled="row.status !== 1">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- Pagination -->
      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>

    <!-- Playback Dialog -->
    <el-dialog v-model="playbackDialogVisible" title="视频回放" width="900px" destroy-on-close>
      <div v-if="playbackRecord" class="playback-content">
        <div class="playback-info">
          <div class="info-item">摄像头：{{ cameraList.find(c => c.id === playbackRecord.cameraId)?.deviceName || '-' }}</div>
          <div class="info-item">分段：{{ playbackRecord.segmentIndex }}</div>
          <div class="info-item">时间：{{ formatDateTime(playbackRecord.startTime) }} - {{ formatDateTime(playbackRecord.endTime) }}</div>
        </div>
        <div class="video-wrapper">
          <video ref="videoRef" controls class="playback-video">
            <source :src="playbackRecord.filePath" type="video/mp4">
            您的浏览器不支持视频播放
          </video>
        </div>
      </div>
      <template #footer>
        <el-button @click="playbackDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.camera-section,
.records-section {
  margin-bottom: 0;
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
  justify-content: flex-end;
}

.filter-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.playback-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.playback-info {
  display: flex;
  gap: 24px;
  font-size: 14px;
  color: var(--el-text-color-regular);
}

.info-item {
  white-space: nowrap;
}

.video-wrapper {
  background: #000;
  border-radius: 8px;
  overflow: hidden;
  min-height: 400px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.playback-video {
  width: 100%;
  max-height: 500px;
}
</style>
