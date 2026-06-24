<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { violationEventApi, violationEventHandleApi, employeeApi, areaApi, deviceApi } from '../api'
import type { ViolationEvent, ViolationEventHandle, Employee, Area, Device } from '../types'

const loading = ref(false)
const timelineLoading = ref(false)
const list = ref<ViolationEvent[]>([])
const timelineList = ref<ViolationEventHandle[]>([])
const employees = ref<Employee[]>([])
const areas = ref<Area[]>([])
const devices = ref<Device[]>([])
const dialogVisible = ref(false)
const handleDialogVisible = ref(false)
const evidenceDialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const handleFormRef = ref()
const saving = ref(false)
const handleSaving = ref(false)

const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const conditionType = ref('and')
const selectedEventId = ref<number | null>(null)
const evidenceData = ref<{ snapshotUrl: string; videoClipUrl: string } | null>(null)
const evidenceTab = ref<'snapshot' | 'video'>('snapshot')

interface Condition { field: string; value: any }
const conditions = ref<Condition[]>([
  { field: 'eventType', value: '' },
])

const fieldDefs = computed(() => [
  { label: '事件类型', value: 'eventType', type: 'input' },
  { label: '事件等级', value: 'eventLevel', type: 'select', options: [
    { label: '一般', value: 1 },
    { label: '严重', value: 2 },
    { label: '重大', value: 3 },
  ]},
  { label: '所属区域', value: 'areaId', type: 'select', options: areas.value.map(a => ({ label: a.name, value: a.id })) },
  { label: '关联设备', value: 'deviceId', type: 'select', options: devices.value.map(d => ({ label: d.name, value: d.id })) },
  { label: '关联员工', value: 'employeeId', type: 'select', options: employees.value.map(e => ({ label: e.name, value: e.id })) },
  { label: '置信度', value: 'confidence', type: 'input' },
  { label: '处理状态', value: 'status', type: 'select', options: [
    { label: '待处理', value: 0 },
    { label: '已处理', value: 1 },
    { label: '误报', value: 2 },
    { label: '已忽略', value: 3 },
  ]},
])

const selectedEvent = computed(() => list.value.find(i => i.id === selectedEventId.value) || null)
const timelineRecords = computed(() => [...timelineList.value].reverse())

function getFieldDef(field: string) { return fieldDefs.value.find(f => f.value === field) }
function addCondition() { conditions.value.push({ field: '', value: null }) }
function removeCondition(index: number) { conditions.value.splice(index, 1) }
function onFieldChange(cond: Condition) { cond.value = null }

const currentUser = JSON.parse(localStorage.getItem('userInfo') || '{}')
const currentEmployeeId = currentUser.employeeId || null

const form = reactive({
  id: undefined as number | undefined,
  areaId: null as number | null,
  deviceId: null as number | null,
  employeeId: null as number | null,
  eventType: '',
  eventLevel: 2,
  confidence: 0.9,
  occurTime: '',
  snapshotUrl: '',
  videoClipUrl: '',
  status: 0,
})

const handleForm = reactive({
  eventId: null as number | null,
  handlerEmployeeId: currentEmployeeId as number | null,
  action: '',
  remark: '',
})

const handleFormRules = {
  action: [{ required: true, message: '请选择处理动作', trigger: 'change' }],
}

const formRules = {
  eventType: [{ required: true, message: '事件类型不能为空', trigger: 'blur' }],
  eventLevel: [{ required: true, message: '请选择事件等级', trigger: 'change' }],
}

async function fetchPage() {
  loading.value = true
  try {
    const params: any = { pageNo: currentPage.value, pageSize: pageSize.value, conditionType: conditionType.value }
    conditions.value.forEach(c => {
      if (c.field && c.value !== '' && c.value !== null && c.value !== undefined) params[c.field] = c.value
    })
    const res = await violationEventApi.page(params)
    list.value = res.records
    total.value = res.total
    if (list.value.length === 0) {
      selectedEventId.value = null
      timelineList.value = []
      return
    }
    if (!selectedEventId.value || !list.value.some(i => i.id === selectedEventId.value)) {
      selectedEventId.value = list.value[0].id
    }
    fetchTimeline(selectedEventId.value)
  } catch (error) { console.error(error) } finally { loading.value = false }
}

async function fetchTimeline(eventId: number | null) {
  if (!eventId) {
    timelineList.value = []
    return
  }
  timelineLoading.value = true
  try {
    const res = await violationEventHandleApi.page({ pageNo: 1, pageSize: 200, conditionType: 'and', eventId })
    timelineList.value = res.records
  } catch (error) {
    console.error(error)
  } finally {
    timelineLoading.value = false
  }
}

async function fetchRelatedData() {
  try {
    const [empRes, areaRes, devRes] = await Promise.all([
      employees.value.length > 0 ? Promise.resolve(employees.value) : employeeApi.list(),
      areas.value.length > 0 ? Promise.resolve(areas.value) : areaApi.list(),
      devices.value.length > 0 ? Promise.resolve(devices.value) : deviceApi.list(),
    ])
    if (employees.value.length === 0) employees.value = empRes
    if (areas.value.length === 0) areas.value = areaRes
    if (devices.value.length === 0) devices.value = devRes
  } catch (error) {
    console.error(error)
  }
}

function handleSearch() { currentPage.value = 1; fetchPage() }
function handleReset() {
  conditions.value = [{ field: 'eventType', value: '' }]
  conditionType.value = 'and'; currentPage.value = 1; fetchPage()
}

function pickEvent(row: ViolationEvent) {
  selectedEventId.value = row.id
  fetchTimeline(row.id)
}

function clearPick() {
  selectedEventId.value = null
  timelineList.value = []
}

function openHandleDialog() {
  if (!selectedEventId.value) return
  handleForm.eventId = selectedEventId.value
  handleForm.handlerEmployeeId = currentEmployeeId
  handleForm.action = ''
  handleForm.remark = ''
  handleDialogVisible.value = true
}

function viewEvidence(row: ViolationEvent) {
  evidenceData.value = {
    snapshotUrl: row.snapshotUrl || '',
    videoClipUrl: row.videoClipUrl || '',
  }
  // Set default tab based on available content
  if (row.snapshotUrl) {
    evidenceTab.value = 'snapshot'
  } else if (row.videoClipUrl) {
    evidenceTab.value = 'video'
  }
  evidenceDialogVisible.value = true
}

function handleImageError(event: Event) {
  console.error('Failed to load snapshot image:', event)
  ElMessage.error('图片加载失败')
}

function handleVideoError(event: Event) {
  console.error('Failed to load video clip:', event)
  ElMessage.error('视频加载失败，请检查URL格式是否正确')
}

function resetHandleForm() {
  handleForm.eventId = null
  handleForm.handlerEmployeeId = currentEmployeeId
  handleForm.action = ''
  handleForm.remark = ''
}

async function saveHandle() {
  if (!handleFormRef.value) return
  try { await handleFormRef.value.validate() } catch { return }
  handleSaving.value = true
  try {
    await violationEventHandleApi.create({
      eventId: handleForm.eventId,
      handlerEmployeeId: handleForm.handlerEmployeeId,
      action: handleForm.action,
      remark: handleForm.remark,
    })
    ElMessage.success('处置记录创建成功')
    handleDialogVisible.value = false
    if (selectedEventId.value) {
      fetchTimeline(selectedEventId.value)
    }
    fetchPage()
  } catch (error) {
    console.error(error)
  } finally {
    handleSaving.value = false
  }
}

function resetForm() {
  form.id = undefined
  form.areaId = null
  form.deviceId = null
  form.employeeId = currentEmployeeId
  form.eventType = ''
  form.eventLevel = 2
  form.confidence = 0.9
  form.occurTime = ''
  form.snapshotUrl = ''
  form.videoClipUrl = ''
  form.status = 0
}

function add() {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

function edit(row: ViolationEvent) {
  isEdit.value = true
  form.id = row.id
  form.areaId = row.areaId
  form.deviceId = row.deviceId
  form.employeeId = currentEmployeeId
  form.eventType = row.eventType
  form.eventLevel = row.eventLevel
  form.confidence = row.confidence
  form.occurTime = row.occurTime
  form.snapshotUrl = row.snapshotUrl
  form.videoClipUrl = row.videoClipUrl
  form.status = row.status
  dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  try { await formRef.value.validate() } catch { return }
  saving.value = true
  try {
    if (isEdit.value && form.id) {
      await violationEventApi.update(form.id, {
        areaId: form.areaId, deviceId: form.deviceId, cameraId: null, employeeId: form.employeeId,
        eventType: form.eventType, eventLevel: form.eventLevel, confidence: form.confidence,
        occurTime: form.occurTime, snapshotUrl: form.snapshotUrl, videoClipUrl: form.videoClipUrl, status: form.status,
      }); ElMessage.success('更新成功')
    } else {
      await violationEventApi.create({
        areaId: form.areaId, deviceId: form.deviceId, cameraId: null, employeeId: form.employeeId,
        eventType: form.eventType, eventLevel: form.eventLevel, confidence: form.confidence,
        occurTime: form.occurTime, snapshotUrl: form.snapshotUrl, videoClipUrl: form.videoClipUrl, status: form.status,
      }); ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    employees.value = []
    areas.value = []
    devices.value = []
    fetchRelatedData()
    fetchPage()
  } catch (error) { console.error(error) } finally { saving.value = false }
}

async function handleDelete(row: ViolationEvent) {
  try {
    await ElMessageBox.confirm(
      `确定要删除事件「${row.eventType}」吗？此操作不可恢复`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' }
    )
    await violationEventApi.delete(row.id)
    ElMessage.success('删除成功')
    employees.value = []
    areas.value = []
    devices.value = []
    fetchRelatedData()
    fetchPage()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

function getLevelText(level: number) {
  const map: Record<number, string> = { 1: '一般', 2: '严重', 3: '重大' }
  return map[level] || '未知'
}

function getLevelType(level: number) {
  const map: Record<number, string> = { 1: 'info', 2: 'warning', 3: 'danger' }
  return map[level] || 'info'
}

function getStatusText(status: number) {
  const map: Record<number, string> = { 0: '待处理', 1: '已处理', 2: '误报', 3: '已忽略' }
  return map[status] || '未知'
}

function getStatusType(status: number) {
  const map: Record<number, string> = { 0: 'warning', 1: 'success', 2: 'info', 3: 'info' }
  return map[status] || 'warning'
}

function getActionText(action: string) {
  const map: Record<string, string> = {
    'CONFIRM': '确认',
    'MARK_FALSE': '标记误报',
    'IGNORE': '忽略',
  }
  return map[action] || action
}

function getActionType(action: string) {
  const map: Record<string, string> = {
    'CONFIRM': 'success',
    'MARK_FALSE': 'info',
    'IGNORE': 'warning',
  }
  return map[action] || 'info'
}

function getHandlerName(handlerEmployeeId: number | null) {
  if (!handlerEmployeeId) return '系统'
  return employees.value.find(e => e.id === handlerEmployeeId)?.name || `员工#${handlerEmployeeId}`
}

function formatDateTime(value: string) {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 16)
}

function handlePageChange(page: number) {
  currentPage.value = page
  fetchPage()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  currentPage.value = 1
  fetchPage()
}

onMounted(() => {
  fetchRelatedData()
  fetchPage()
})
</script>

<template>
  <div class="page-wrap">
    <el-card shadow="never" class="search-card">
      <div class="condition-header">
        <span class="condition-title">筛选条件</span>
        <el-radio-group v-model="conditionType" size="small">
          <el-radio-button label="and">且(AND)</el-radio-button>
          <el-radio-button label="or">或(OR)</el-radio-button>
        </el-radio-group>
      </div>
      <div class="condition-list">
        <div v-for="(cond, idx) in conditions" :key="idx" class="condition-row">
          <span v-if="idx > 0" class="condition-connector">{{ conditionType === 'and' ? '且' : '或' }}</span>
          <el-select v-model="cond.field" placeholder="选择字段" class="cond-field" @change="onFieldChange(cond)">
            <el-option v-for="f in fieldDefs" :key="f.value" :label="f.label" :value="f.value" />
          </el-select>
          <template v-if="cond.field">
            <el-select v-if="getFieldDef(cond.field)?.type === 'select'" v-model="cond.value" :placeholder="getFieldDef(cond.field)?.label" clearable class="cond-value">
              <el-option v-for="opt in (getFieldDef(cond.field)?.options || [])" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
            <el-input v-else v-model="cond.value" :placeholder="getFieldDef(cond.field)?.label" clearable class="cond-value" />
          </template>
          <el-button v-if="conditions.length > 1" :icon="'Delete'" circle size="small" type="danger" plain @click="removeCondition(idx)" />
        </div>
      </div>
      <div class="condition-actions">
        <el-button size="small" @click="addCondition">+ 添加条件</el-button>
        <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
        <el-button size="small" @click="handleReset">重置</el-button>
      </div>
    </el-card>

    <div class="grid">
      <el-card shadow="never" class="left">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">异常事件列表</div>
            <div class="spacer" />
            <el-button size="small" @click="clearPick" :disabled="!selectedEvent">清除选中</el-button>
            <el-button type="primary" size="small" @click="add">新增事件</el-button>
          </div>
        </template>
        <div class="table-wrapper">
          <el-table :data="list" v-loading="loading" size="small" style="width: 100%; min-width: 900px" stripe height="560" @row-click="pickEvent">
          <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
          <el-table-column prop="eventType" label="事件类型" width="100" />
          <el-table-column label="等级" width="70">
            <template #default="{ row }">
              <el-tag size="small" :type="getLevelType(row.eventLevel)" effect="dark">
                {{ getLevelText(row.eventLevel) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="区域" width="110">
            <template #default="{ row }">
              {{ areas.find(a => a.id === row.areaId)?.name || '-' }}
            </template>
          </el-table-column>
          <el-table-column label="发生时间" width="150">
            <template #default="{ row }">
              {{ formatDateTime(row.occurTime) }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag size="small" :type="getStatusType(row.status)" effect="dark">
                {{ getStatusText(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click.stop="edit(row)">编辑</el-button>
              <el-button link type="primary" size="small" @click.stop="viewEvidence(row)" :disabled="!row.snapshotUrl && !row.videoClipUrl">查看证据</el-button>
              <el-button link type="danger" size="small" @click.stop="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        </div>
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

      <el-card shadow="never" class="right">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">处置时间线</div>
            <div style="display: flex; gap: 8px; align-items: center;">
              <el-tag v-if="selectedEvent" size="small" type="info">事件#{{ selectedEvent.id }}</el-tag>
              <el-button v-if="selectedEvent" type="primary" size="small" @click="openHandleDialog">新增处置</el-button>
            </div>
          </div>
        </template>

        <template v-if="selectedEvent">
          <div class="summary">
            <div class="s-title">{{ selectedEvent.eventType }}</div>
            <div class="s-sub">
              <span>区域：{{ areas.find(a => a.id === selectedEvent.areaId)?.name || '-' }}</span>
              <span class="dot">·</span>
              <span>设备：{{ devices.find(d => d.id === selectedEvent.deviceId)?.name || '-' }}</span>
              <span class="dot">·</span>
              <span>发生时间：{{ formatDateTime(selectedEvent.occurTime) }}</span>
            </div>
          </div>
        </template>
        <template v-else>
          <div class="empty">请选择左侧异常事件查看处置时间线</div>
        </template>

        <div v-loading="timelineLoading" element-loading-background="rgba(9, 19, 40, 0.35)">
          <el-timeline v-if="selectedEvent && timelineRecords.length > 0">
            <el-timeline-item
              v-for="r in timelineRecords"
              :key="r.id"
              :timestamp="formatDateTime(r.createdAt)"
              placement="top"
            >
              <el-card shadow="never" class="rec">
                <div class="rec-top">
                  <div class="rec-action">{{ getActionText(r.action) }}</div>
                  <el-tag size="small" :type="getActionType(r.action)">{{ getHandlerName(r.handlerEmployeeId) }}</el-tag>
                </div>
                <div class="rec-sub">{{ r.remark || '无备注' }}</div>
                <div class="rec-meta">关联事件：#{{ r.eventId }}</div>
              </el-card>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-else-if="selectedEvent" description="暂无处置记录" />
        </div>
      </el-card>
    </div>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑事件' : '新增事件'" width="600px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-form-item label="事件类型" prop="eventType">
          <el-input v-model="form.eventType" placeholder="如：未戴安全帽" />
        </el-form-item>
        <el-form-item label="等级" prop="eventLevel">
          <el-radio-group v-model="form.eventLevel">
            <el-radio :label="1">一般</el-radio>
            <el-radio :label="2">严重</el-radio>
            <el-radio :label="3">重大</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="置信度">
          <el-slider v-model="form.confidence" :min="0" :max="1" :step="0.01" />
        </el-form-item>
        <el-form-item label="区域">
          <el-select v-model="form.areaId" placeholder="请选择区域" clearable style="width: 100%">
            <el-option v-for="item in areas" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="设备">
          <el-select v-model="form.deviceId" placeholder="请选择设备" clearable style="width: 100%">
            <el-option v-for="item in devices" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="员工">
          <el-input :model-value="employees.find(e => e.id === currentEmployeeId)?.name || '未知用户'" disabled />
        </el-form-item>
        <el-form-item label="发生时间">
          <el-date-picker v-model="form.occurTime" type="datetime" placeholder="选择时间" style="width: 100%" />
        </el-form-item>
        <el-form-item label="快照URL">
          <el-input v-model="form.snapshotUrl" placeholder="请输入快照URL" />
        </el-form-item>
        <el-form-item label="视频URL">
          <el-input v-model="form.videoClipUrl" placeholder="请输入视频URL" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio :label="0">待处理</el-radio>
            <el-radio :label="1">已处理</el-radio>
            <el-radio :label="2">误报</el-radio>
            <el-radio :label="3">已忽略</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="handleDialogVisible" title="新增处置记录" width="500px" destroy-on-close>
      <el-form ref="handleFormRef" :model="handleForm" :rules="handleFormRules" label-width="100px">
        <el-form-item label="关联事件">
          <el-input :model-value="selectedEvent ? `#${selectedEvent.id} ${selectedEvent.eventType}` : ''" disabled />
        </el-form-item>
        <el-form-item label="处理人">
          <el-input :model-value="employees.find(e => e.id === currentEmployeeId)?.name || '未知用户'" disabled />
        </el-form-item>
        <el-form-item label="处理动作" prop="action">
          <el-select v-model="handleForm.action" placeholder="请选择处理动作" style="width: 100%">
            <el-option label="确认" value="CONFIRM" />
            <el-option label="标记误报" value="MARK_FALSE" />
            <el-option label="忽略" value="IGNORE" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="handleForm.remark" type="textarea" :rows="3" placeholder="请输入备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="handleSaving" @click="saveHandle">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="evidenceDialogVisible" title="查看证据" width="800px" destroy-on-close>
      <div v-if="evidenceData" class="evidence-content">
        <div v-if="evidenceData.snapshotUrl && (evidenceTab === 'snapshot' || !evidenceData.videoClipUrl)" class="evidence-section">
          <div class="evidence-label">快照图片</div>
          <div class="evidence-media-wrapper">
            <img :src="evidenceData.snapshotUrl" alt="快照" class="evidence-image" @error="handleImageError" />
          </div>
        </div>
        
        <div v-if="evidenceData.videoClipUrl && (evidenceTab === 'video' || !evidenceData.snapshotUrl)" class="evidence-section">
          <div class="evidence-label">视频片段</div>
          <div class="evidence-media-wrapper">
            <video :src="evidenceData.videoClipUrl" controls class="evidence-video" @error="handleVideoError">
              您的浏览器不支持视频播放
            </video>
          </div>
        </div>
        
        <div v-if="!evidenceData.snapshotUrl && !evidenceData.videoClipUrl" class="empty-evidence">
          暂无证据
        </div>
      </div>
      <template #footer>
        <div v-if="evidenceData.snapshotUrl && evidenceData.videoClipUrl" class="footer-tabs">
          <el-radio-group v-model="evidenceTab" size="large">
            <el-radio-button label="snapshot">快照图片</el-radio-button>
            <el-radio-button label="video">视频片段</el-radio-button>
          </el-radio-group>
        </div>
        <div class="footer-actions">
          <el-button @click="evidenceDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrap { display: flex; flex-direction: column; gap: 14px; }
.search-card :deep(.el-card__body) { padding-bottom: 10px; }
.condition-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.condition-title { font-size: 14px; font-weight: 600; }
.condition-list { display: flex; flex-direction: column; gap: 0; }
.condition-row { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px dashed var(--app-border, #303030); }
.condition-row:last-child { border-bottom: none; }
.condition-connector { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; font-size: 12px; font-weight: 600; background: var(--el-color-primary-light-9); color: var(--el-color-primary); flex-shrink: 0; }
.cond-field { width: 140px; flex-shrink: 0; }
.cond-value { width: 180px; flex-shrink: 0; }
.condition-actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--app-border, #303030); }
.spacer { flex: 1; }
.grid { display: grid; grid-template-columns: 1fr 1.1fr; gap: 14px; align-items: start; }
.table-wrapper { overflow-x: auto; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.panel-title { font-weight: 800; }
.muted { font-size: 12px; color: var(--app-text); opacity: 0.88; }
.summary { margin-bottom: 12px; padding: 10px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.03); }
.s-title { font-weight: 900; }
.s-sub { margin-top: 6px; font-size: 12px; color: var(--app-text); opacity: 0.9; display: flex; flex-wrap: wrap; gap: 6px; }
.dot { opacity: 0.5; }
.empty { height: 54px; display: grid; place-items: center; opacity: 0.88; font-size: 12px; border: 1px dashed rgba(255, 255, 255, 0.14); border-radius: 12px; margin-bottom: 12px; }
.rec { border-color: rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.03); box-shadow: none; }
.rec-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.rec-action { font-weight: 800; }
.rec-sub { margin-top: 6px; font-size: 12px; color: var(--app-text); opacity: 0.9; }
.rec-meta { font-size: 12px; color: var(--app-text); opacity: 0.7; margin-top: 6px; }
.evidence-content { display: flex; flex-direction: column; gap: 16px; }
.evidence-section { display: flex; flex-direction: column; gap: 8px; }
.evidence-label { font-size: 13px; font-weight: 600; color: var(--el-text-color-primary); }
.evidence-media-wrapper { border-radius: 10px; overflow: hidden; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); display: flex; align-items: center; justify-content: center; min-height: 250px; max-height: 400px; box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2); border: 1px solid rgba(255, 255, 255, 0.08); }
.evidence-image { max-width: 100%; max-height: 400px; object-fit: contain; }
.evidence-video { max-width: 100%; max-height: 400px; width: auto; height: auto; }
.empty-evidence { text-align: center; padding: 40px 30px; color: var(--app-text); opacity: 0.6; border: 2px dashed rgba(255, 255, 255, 0.1); border-radius: 10px; }
.footer-tabs { display: flex; justify-content: center; }
.footer-actions { display: flex; justify-content: flex-end; margin-top: 12px; }
.rec-meta { margin-top: 6px; font-size: 12px; color: var(--app-text); opacity: 0.78; }
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 16px; }
@media (max-width: 1200px) { .grid { grid-template-columns: 1fr; } }
</style>
