import dayjs from 'dayjs'
import type { MineArea } from '../stores/app'

export type AlarmLevel = 'P1' | 'P2' | 'P3'
export type AlarmStatus = '未处理' | '处理中' | '已闭环' | '已忽略'

export type Camera = {
  id: string
  name: string
  area: MineArea
  status: '在线' | '离线' | '维护中'
  ai: Array<'安全帽' | '反光衣' | '烟火' | '越界' | '聚集' | '摔倒' | '车辆超速'>
  lastHeartbeatAt: string
}

export type Alarm = {
  id: string
  level: AlarmLevel
  type: string
  area: MineArea
  cameraId: string
  cameraName: string
  happenedAt: string
  status: AlarmStatus
  assignee: string
  snapshot: string
  description: string
}

export const areas: MineArea[] = ['主井口', '副井口', '选矿厂', '皮带廊道', '炸药库', '堆场']

function ts(v: dayjs.ConfigType) {
  return dayjs(v).format('YYYY-MM-DD HH:mm:ss')
}

export const cameras: Camera[] = [
  {
    id: 'CAM-001',
    name: '主井口-人车通道-01',
    area: '主井口',
    status: '在线',
    ai: ['安全帽', '反光衣', '越界', '聚集'],
    lastHeartbeatAt: ts(dayjs().subtract(9, 'second')),
  },
  {
    id: 'CAM-002',
    name: '皮带廊道-落料点-02',
    area: '皮带廊道',
    status: '在线',
    ai: ['烟火', '摔倒', '越界'],
    lastHeartbeatAt: ts(dayjs().subtract(14, 'second')),
  },
  {
    id: 'CAM-003',
    name: '选矿厂-破碎车间-03',
    area: '选矿厂',
    status: '维护中',
    ai: ['安全帽', '反光衣', '聚集'],
    lastHeartbeatAt: ts(dayjs().subtract(11, 'minute')),
  },
  {
    id: 'CAM-004',
    name: '堆场-装载区-04',
    area: '堆场',
    status: '离线',
    ai: ['车辆超速', '越界'],
    lastHeartbeatAt: ts(dayjs().subtract(2, 'hour')),
  },
  {
    id: 'CAM-005',
    name: '副井口-人员通道-05',
    area: '副井口',
    status: '在线',
    ai: ['安全帽', '反光衣', '越界'],
    lastHeartbeatAt: ts(dayjs().subtract(7, 'second')),
  },
  {
    id: 'CAM-006',
    name: '副井口-车辆出入口-06',
    area: '副井口',
    status: '在线',
    ai: ['车辆超速', '越界'],
    lastHeartbeatAt: ts(dayjs().subtract(20, 'second')),
  },
  {
    id: 'CAM-007',
    name: '选矿厂-精矿皮带-07',
    area: '选矿厂',
    status: '在线',
    ai: ['烟火', '越界', '摔倒'],
    lastHeartbeatAt: ts(dayjs().subtract(28, 'second')),
  },
  {
    id: 'CAM-008',
    name: '皮带廊道-检修口-08',
    area: '皮带廊道',
    status: '维护中',
    ai: ['越界', '摔倒'],
    lastHeartbeatAt: ts(dayjs().subtract(36, 'minute')),
  },
  {
    id: 'CAM-009',
    name: '炸药库-库门外侧-09',
    area: '炸药库',
    status: '在线',
    ai: ['烟火', '越界', '聚集'],
    lastHeartbeatAt: ts(dayjs().subtract(12, 'second')),
  },
  {
    id: 'CAM-010',
    name: '炸药库-装卸区-10',
    area: '炸药库',
    status: '在线',
    ai: ['烟火', '越界', '安全帽', '反光衣'],
    lastHeartbeatAt: ts(dayjs().subtract(15, 'second')),
  },
  {
    id: 'CAM-011',
    name: '主井口-入井闸机-11',
    area: '主井口',
    status: '在线',
    ai: ['安全帽', '反光衣', '聚集'],
    lastHeartbeatAt: ts(dayjs().subtract(10, 'second')),
  },
  {
    id: 'CAM-012',
    name: '堆场-车辆坡道-12',
    area: '堆场',
    status: '在线',
    ai: ['车辆超速', '越界', '摔倒'],
    lastHeartbeatAt: ts(dayjs().subtract(19, 'second')),
  },
]

export const alarms: Alarm[] = [
  {
    id: 'ALM-20260423-0007',
    level: 'P1',
    type: '未佩戴安全帽',
    area: '主井口',
    cameraId: 'CAM-001',
    cameraName: '主井口-人车通道-01',
    happenedAt: ts(dayjs().subtract(3, 'minute')),
    status: '未处理',
    assignee: '值班长-张强',
    snapshot: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=1200&q=60&auto=format&fit=crop',
    description: 'AI检测到人员未佩戴安全帽进入人车通道，建议现场语音提示并登记。',
  },
  {
    id: 'ALM-20260423-0006',
    level: 'P2',
    type: '区域越界',
    area: '皮带廊道',
    cameraId: 'CAM-002',
    cameraName: '皮带廊道-落料点-02',
    happenedAt: ts(dayjs().subtract(18, 'minute')),
    status: '处理中',
    assignee: '安监员-李娜',
    snapshot: 'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=1200&q=60&auto=format&fit=crop',
    description: '人员进入皮带落料点禁入区，已推送对讲提醒，待复核。',
  },
  {
    id: 'ALM-20260423-0005',
    level: 'P3',
    type: '人员聚集',
    area: '选矿厂',
    cameraId: 'CAM-003',
    cameraName: '选矿厂-破碎车间-03',
    happenedAt: ts(dayjs().subtract(46, 'minute')),
    status: '已闭环',
    assignee: '班组长-王敏',
    snapshot: 'https://images.unsplash.com/photo-1542317854-564642d49d7a?w=1200&q=60&auto=format&fit=crop',
    description: '破碎车间门口短时聚集，已疏散并记录。',
  },
  {
    id: 'ALM-20260423-0004',
    level: 'P2',
    type: '烟火识别',
    area: '炸药库',
    cameraId: 'CAM-009',
    cameraName: '炸药库-库门外侧-09',
    happenedAt: ts(dayjs().subtract(2, 'hour')),
    status: '已忽略',
    assignee: '系统',
    snapshot: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=1200&q=60&auto=format&fit=crop',
    description: '疑似焊接火花误报，已标注忽略并用于模型回灌。',
  },
  {
    id: 'ALM-20260423-0003',
    level: 'P1',
    type: '车辆超速',
    area: '堆场',
    cameraId: 'CAM-012',
    cameraName: '堆场-车辆坡道-12',
    happenedAt: ts(dayjs().subtract(27, 'minute')),
    status: '处理中',
    assignee: '调度员-赵磊',
    snapshot: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&q=60&auto=format&fit=crop',
    description: '车辆在坡道区域速度异常，已联动广播提示并通知现场管控。',
  },
  {
    id: 'ALM-20260423-0002',
    level: 'P2',
    type: '未穿反光衣',
    area: '副井口',
    cameraId: 'CAM-005',
    cameraName: '副井口-人员通道-05',
    happenedAt: ts(dayjs().subtract(58, 'minute')),
    status: '未处理',
    assignee: '安监员-李娜',
    snapshot: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=60&auto=format&fit=crop',
    description: '人员进入通道未按规定穿戴反光衣，建议现场提醒并补充培训记录。',
  },
  {
    id: 'ALM-20260423-0001',
    level: 'P3',
    type: '疑似摔倒',
    area: '皮带廊道',
    cameraId: 'CAM-008',
    cameraName: '皮带廊道-检修口-08',
    happenedAt: ts(dayjs().subtract(4, 'hour')),
    status: '已闭环',
    assignee: '值班长-张强',
    snapshot: 'https://images.unsplash.com/photo-1520975916090-3105956dac38?w=1200&q=60&auto=format&fit=crop',
    description: '检修口附近疑似人员跌倒，现场确认系弯腰拾取工具导致误判，已标注样本并归档。',
  },
]

export function kpi() {
  const totalCameras = cameras.length
  const online = cameras.filter((c) => c.status === '在线').length
  const offline = cameras.filter((c) => c.status === '离线').length
  const maintain = cameras.filter((c) => c.status === '维护中').length

  const unhandled = alarms.filter((a) => a.status === '未处理').length
  const processing = alarms.filter((a) => a.status === '处理中').length
  const closed = alarms.filter((a) => a.status === '已闭环').length

  return {
    totalCameras,
    online,
    offline,
    maintain,
    unhandled,
    processing,
    closed,
  }
}

