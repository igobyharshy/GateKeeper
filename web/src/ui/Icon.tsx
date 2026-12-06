// Material icons (outlined), the same set Ontrack uses.
import {
  MdAdd, MdArrowBack, MdBarChart, MdBlock, MdCheck, MdCheckCircle, MdChevronLeft, MdChevronRight, MdClose,
  MdContentCopy, MdDeleteOutline, MdDevices, MdDragIndicator, MdExpandLess, MdExpandMore, MdFilterList, MdInfoOutline,
  MdLaptopWindows, MdLockOpen, MdLockOutline, MdLogout, MdMoreVert, MdOpenInNew, MdOutlineAccessTime, MdOutlineCalendarMonth,
  MdOutlineCalendarViewWeek, MdOutlineCategory, MdOutlineDarkMode, MdOutlineDashboard, MdOutlineDialpad, MdOutlineDownload,
  MdOutlineEdit, MdOutlineEmojiEvents, MdOutlineExtension, MdOutlineFolder, MdOutlineHourglassBottom, MdOutlineInsights,
  MdOutlineKeyboard, MdOutlineLightMode, MdOutlineLocalFireDepartment, MdOutlinePalette, MdOutlinePerson,
  MdOutlinePhoneAndroid, MdOutlineSchedule, MdOutlineSettings, MdOutlineSettingsBrightness, MdOutlineShield, MdOutlineTimer,
  MdOutlineToday, MdOutlineTune, MdOutlineViewTimeline, MdRefresh, MdRemove, MdSearch, MdStar, MdStarBorder, MdStarHalf,
  MdSubdirectoryArrowRight, MdTrendingDown, MdTrendingFlat, MdTrendingUp, MdUnfoldMore, MdWeb, MdOutlineSync, MdOutlineDonutLarge,
  MdOutlineScience, MdOutlineForum, MdAlternateEmail, MdOutlineWarningAmber, MdOutlineFlag, MdOutlineLabel, MdApps, MdPublic, MdOutlineVideoLibrary,
  MdOutlineTouchApp, MdOutlineUpload, MdWifi, MdPauseCircleOutline, MdPlayCircleOutline, MdOutlinePhotoCamera,
  MdCheckBox, MdCheckBoxOutlineBlank, MdDriveFileMove, MdOutlineGroups, MdOutlineLink, MdOutlineVisibility,
} from 'react-icons/md'
import type { IconType } from 'react-icons'
import type { CSSProperties } from 'react'

const MAP = {
  add: MdAdd, back: MdArrowBack, bar: MdBarChart, block: MdBlock, check: MdCheck, checkCircle: MdCheckCircle,
  chevLeft: MdChevronLeft, chevRight: MdChevronRight, close: MdClose, copy: MdContentCopy, trash: MdDeleteOutline,
  devices: MdDevices, drag: MdDragIndicator, chevUp: MdExpandLess, chevDown: MdExpandMore, filter: MdFilterList,
  info: MdInfoOutline, pc: MdLaptopWindows, lockOpen: MdLockOpen, lock: MdLockOutline, logout: MdLogout, moreV: MdMoreVert,
  open: MdOpenInNew, clock: MdOutlineAccessTime, month: MdOutlineCalendarMonth, week: MdOutlineCalendarViewWeek,
  category: MdOutlineCategory, dark: MdOutlineDarkMode, dashboard: MdOutlineDashboard, dialpad: MdOutlineDialpad,
  download: MdOutlineDownload, upload: MdOutlineUpload, edit: MdOutlineEdit, trophy: MdOutlineEmojiEvents, extension: MdOutlineExtension,
  folder: MdOutlineFolder, hourglass: MdOutlineHourglassBottom, insights: MdOutlineInsights, keyboard: MdOutlineKeyboard,
  light: MdOutlineLightMode, flame: MdOutlineLocalFireDepartment, palette: MdOutlinePalette, person: MdOutlinePerson,
  phone: MdOutlinePhoneAndroid, schedule: MdOutlineSchedule, settings: MdOutlineSettings, autoTheme: MdOutlineSettingsBrightness,
  shield: MdOutlineShield, timer: MdOutlineTimer, today: MdOutlineToday, tune: MdOutlineTune, timeline: MdOutlineViewTimeline,
  refresh: MdRefresh, remove: MdRemove, search: MdSearch, star: MdStar, starO: MdStarBorder, starHalf: MdStarHalf,
  subdir: MdSubdirectoryArrowRight, down: MdTrendingDown, flat: MdTrendingFlat, up: MdTrendingUp, unfold: MdUnfoldMore,
  web: MdWeb, sync: MdOutlineSync, donut: MdOutlineDonutLarge, science: MdOutlineScience, warn: MdOutlineWarningAmber,
  flag: MdOutlineFlag, label: MdOutlineLabel, apps: MdApps, globe: MdPublic, video: MdOutlineVideoLibrary,
  touch: MdOutlineTouchApp, wifi: MdWifi, pause: MdPauseCircleOutline, play: MdPlayCircleOutline, camera: MdOutlinePhotoCamera, forum: MdOutlineForum, at: MdAlternateEmail,
  checkBox: MdCheckBox, checkBoxOff: MdCheckBoxOutlineBlank, move: MdDriveFileMove, group: MdOutlineGroups, link: MdOutlineLink, visibility: MdOutlineVisibility,
} satisfies Record<string, IconType>

export type IconName = keyof typeof MAP

export function Icon({ name, size, className, style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  const C = MAP[name]
  return <C className={'icon' + (className ? ' ' + className : '')} style={size ? { width: size, height: size, ...style } : style} aria-hidden />
}
