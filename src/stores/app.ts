import { defineStore } from 'pinia'

export type MineArea = '主井口' | '副井口' | '选矿厂' | '皮带廊道' | '炸药库' | '堆场'

export const useAppStore = defineStore('app', {
  state: () => ({
    mineName: '河南三瑞科技',
    currentArea: '主井口' as MineArea,
    shift: '白班' as '白班' | '夜班',
    onlineRate: 0.962,
    sidebarCollapsed: false,
  }),
  actions: {
    setArea(area: MineArea) {
      this.currentArea = area
    },
    setMineName(name: string) {
      this.mineName = name
    },
    toggleSidebar() {
      this.sidebarCollapsed = !this.sidebarCollapsed
    },
    toggleShift() {
      this.shift = this.shift === '白班' ? '夜班' : '白班'
    },
  },
})

