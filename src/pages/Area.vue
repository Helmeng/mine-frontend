<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { areaApi } from '../api/area'
import type { Area, PageResult } from '../types'

const loading = ref(false)
const list = ref<Area[]>([])
const allAreas = ref<Area[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const saving = ref(false)

const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const conditionType = ref('and')

interface Condition { field: string; value: any }
const conditions = ref<Condition[]>([
  { field: 'name', value: '' },
])

const areaTypeOptions = [
  { label: '采煤工作面', value: '采煤工作面' },
  { label: '掘进工作面', value: '掘进工作面' },
  { label: '运输巷道', value: '运输巷道' },
  { label: '通风巷道', value: '通风巷道' },
  { label: '机电硐室', value: '机电硐室' },
  { label: '其他', value: '其他' },
]

const fieldDefs = computed(() => [
  { label: '区域名称', value: 'name', type: 'input' },
  { label: '区域编码', value: 'code', type: 'input' },
  { label: '上级区域', value: 'parentId', type: 'select', options: allAreas.value.map(a => ({ label: a.name, value: a.id })) },
  { label: '区域类型', value: 'areaType', type: 'select', options: areaTypeOptions },
  { label: '风险等级', value: 'riskLevel', type: 'select', options: [
    { label: '低风险', value: 1 },
    { label: '中风险', value: 2 },
    { label: '高风险', value: 3 },
  ]},
  { label: '状态', value: 'status', type: 'select', options: [
    { label: '启用', value: 1 },
    { label: '禁用', value: 0 },
  ]},
])

function getFieldDef(field: string) { return fieldDefs.value.find(f => f.value === field) }
function addCondition() { conditions.value.push({ field: '', value: null }) }
function removeCondition(index: number) { conditions.value.splice(index, 1) }
function onFieldChange(cond: Condition) { cond.value = null }

const form = reactive({
  id: undefined as number | undefined,
  name: '',
  code: '',
  parentId: null as number | null,
  areaType: '',
  riskLevel: 1,
  status: 1,
})

const formRules = {
  name: [{ required: true, message: '区域名称不能为空', trigger: 'blur' }],
  code: [{ required: true, message: '区域编码不能为空', trigger: 'blur' }],
  areaType: [{ required: true, message: '请选择区域类型', trigger: 'change' }],
}

async function fetchPage() {
  loading.value = true
  try {
    const params: any = { pageNo: currentPage.value, pageSize: pageSize.value, conditionType: conditionType.value }
    conditions.value.forEach(c => {
      if (c.field && c.value !== '' && c.value !== null && c.value !== undefined) params[c.field] = c.value
    })
    const res = await areaApi.page(params)
    list.value = res.records
    total.value = res.total
  } catch (error) { console.error(error) } finally { loading.value = false }
}

async function fetchAllAreas() {
  try { allAreas.value = await areaApi.list() } catch (error) { console.error(error) }
}

function handleSearch() { currentPage.value = 1; fetchPage() }
function handleReset() {
  conditions.value = [{ field: 'name', value: '' }]
  conditionType.value = 'and'; currentPage.value = 1; fetchPage()
}

function resetForm() { form.id = undefined; form.name = ''; form.code = ''; form.parentId = null; form.areaType = ''; form.riskLevel = 1; form.status = 1 }
function add() { isEdit.value = false; resetForm(); dialogVisible.value = true }
function edit(row: Area) {
  isEdit.value = true; form.id = row.id; form.name = row.name; form.code = row.code; form.parentId = row.parentId; form.areaType = row.areaType; form.riskLevel = row.riskLevel; form.status = row.status; dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  try { await formRef.value.validate() } catch { return }
  saving.value = true
  try {
    if (isEdit.value && form.id) {
      await areaApi.update(form.id, { name: form.name, code: form.code, parentId: form.parentId, areaType: form.areaType, riskLevel: form.riskLevel, status: form.status }); ElMessage.success('更新成功')
    } else {
      await areaApi.create({ name: form.name, code: form.code, parentId: form.parentId, areaType: form.areaType, riskLevel: form.riskLevel, status: form.status })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false; fetchAllAreas(); fetchPage()
  } catch (error) { console.error(error) } finally { saving.value = false }
}

async function handleDelete(row: Area) {
  try {
    await ElMessageBox.confirm(`确定要删除区域「${row.name}」吗？此操作不可恢复`, '删除确认', { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' })
    await areaApi.delete(row.id); ElMessage.success('删除成功'); fetchAllAreas(); fetchPage()
  } catch (error) { if (error !== 'cancel') console.error(error) }
}

function getRiskText(level: number) { const m: Record<number, string> = { 1: '低风险', 2: '中风险', 3: '高风险' }; return m[level] || '未知' }
function getRiskType(level: number) { const m: Record<number, string> = { 1: 'success', 2: 'warning', 3: 'danger' }; return m[level] || 'info' }
function getStatusText(s: number) { return s === 1 ? '启用' : '禁用' }
function getStatusType(s: number) { return s === 1 ? 'success' : 'danger' }
function handlePageChange(page: number) { currentPage.value = page; fetchPage() }
function handleSizeChange(size: number) { pageSize.value = size; currentPage.value = 1; fetchPage() }

onMounted(() => { fetchAllAreas(); fetchPage() })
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

    <el-card shadow="never">
      <div class="table-toolbar">
        <span class="table-title">区域列表</span>
        <el-button type="primary" @click="add">新增区域</el-button>
      </div>
      <el-table :data="list" v-loading="loading" size="small" style="width: 100%" stripe>
        <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
        <el-table-column prop="name" label="区域名称" min-width="160" />
        <el-table-column prop="code" label="区域编码" width="140" />
        <el-table-column label="上级区域" width="140">
          <template #default="{ row }">{{ row.parentId ? allAreas.find(a => a.id === row.parentId)?.name || `ID:${row.parentId}` : '-' }}</template>
        </el-table-column>
        <el-table-column prop="areaType" label="区域类型" width="120" />
        <el-table-column label="风险等级" width="100">
          <template #default="{ row }"><el-tag size="small" :type="getRiskType(row.riskLevel)" effect="dark">{{ getRiskText(row.riskLevel) }}</el-tag></template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }"><el-tag size="small" :type="getStatusType(row.status)" effect="dark">{{ getStatusText(row.status) }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="edit(row)">编辑</el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrap">
        <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="total" layout="total, sizes, prev, pager, next, jumper" @current-change="handlePageChange" @size-change="handleSizeChange" />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑区域' : '新增区域'" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-form-item label="区域名称" prop="name"><el-input v-model="form.name" placeholder="请输入区域名称" /></el-form-item>
        <el-form-item label="区域编码" prop="code"><el-input v-model="form.code" placeholder="请输入区域编码" /></el-form-item>
        <el-form-item label="上级区域"><el-select v-model="form.parentId" placeholder="无（顶级区域）" clearable style="width: 100%"><el-option v-for="item in allAreas.filter(a => a.id !== form.id)" :key="item.id" :label="item.name" :value="item.id" /></el-select></el-form-item>
        <el-form-item label="区域类型" prop="areaType"><el-select v-model="form.areaType" placeholder="请选择区域类型" style="width: 100%"><el-option v-for="opt in areaTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" /></el-select></el-form-item>
        <el-form-item label="风险等级"><el-radio-group v-model="form.riskLevel"><el-radio :label="1">低风险</el-radio><el-radio :label="2">中风险</el-radio><el-radio :label="3">高风险</el-radio></el-radio-group></el-form-item>
        <el-form-item label="状态"><el-radio-group v-model="form.status"><el-radio :label="1">启用</el-radio><el-radio :label="0">禁用</el-radio></el-radio-group></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">确定</el-button>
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
.table-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.table-title { font-size: 15px; font-weight: 600; }
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 16px; }
</style>
