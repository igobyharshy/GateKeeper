// Material icons (outlined), the same set Ontrack uses.
import { MdOutlineAccessibilityNew, MdOutlineLayers } from 'react-icons/md'
import {
  MdOutlineBatteryChargingFull, MdPowerSettingsNew, MdBackspace,
  MdAdd, MdArrowBack, MdBarChart, MdBlock, MdCheck, MdCheckCircle, MdChevronLeft, MdChevronRight, MdClose,
  MdContentCopy, MdDeleteOutline, MdDevices, MdDragIndicator, MdExpandLess, MdExpandMore, MdFilterList, MdInfoOutline,
  MdLaptopWindows, MdLockOpen, MdLockOutline, MdLogout, MdMoreVert, MdOpenInNew, MdOutlineAccessTime, MdOutlineCalendarMonth,
  MdOutlineCalendarViewWeek, MdOutlineCategory, MdOutlineDarkMode, MdOutlineDashboard, MdOutlineDialpad, MdOutlineDownload,
  MdOutlineEdit, MdOutlineEmojiEvents, MdOutlineExtension, MdOutlineFolder, MdOutlineHourglassBottom, MdOutlineInsights,
  MdOutlineKeyboard, MdOutlineLightMode, MdOutlineLocalFireDepartment, MdOutlinePalette, MdOutlinePerson,
  MdOutlinePhoneAndroid, MdOutlineSchedule, MdOutlineSettings, MdOutlineSettingsBrightness, MdOutlineShield, MdOutlineTimer,
  MdOutlineToday, MdOutlineTune, MdOutlineFitScreen, MdOutlineViewTimeline, MdRefresh, MdRemove, MdSearch, MdStar, MdStarBorder, MdStarHalf,
  MdSubdirectoryArrowRight, MdTrendingDown, MdTrendingFlat, MdTrendingUp, MdUnfoldMore, MdWeb, MdOutlineSync, MdOutlineDonutLarge,
  MdOutlineScience, MdOutlineForum, MdAlternateEmail, MdOutlineWarningAmber, MdOutlineFlag, MdOutlineLabel, MdApps, MdPublic, MdOutlineVideoLibrary,
  MdOutlineTouchApp, MdOutlineUpload, MdWifi, MdPauseCircleOutline, MdPlayCircleOutline, MdOutlinePhotoCamera,
  MdCheckBox, MdCheckBoxOutlineBlank, MdIndeterminateCheckBox, MdDriveFileMove, MdOutlineGroups, MdOutlineLink, MdOutlineVisibility, MdDashboard, MdGroups, MdSettings, MdTimer, MdSmartDisplay, MdViewAgenda,
  MdOutlineCall, MdOutlineShare, MdOutlineKey, MdOutlineVisibilityOff, MdOutlineNotifications, MdNotifications, MdOutlineSort, MdOutlineCloudOff,
  MdArrowUpward, MdArrowDownward, MdOutlineThumbsUpDown, MdOutlineArchive, MdOutlineUnarchive, MdOutlineSwipeVertical, MdOutlineSmartDisplay, MdSelectAll, MdOutlineSwapVert, MdOutlineErrorOutline, MdRadioButtonChecked, MdRadioButtonUnchecked,
} from 'react-icons/md'
import type { IconType } from 'react-icons'
import type { CSSProperties } from 'react'

/**
 * "Block" for the page you're on. Material has no filled form of this glyph (a filled disc reads as a
 * solid ball and loses the slash), so the selected form is the same ring and slash at a heavier
 * weight, as Material Symbols does for glyphs without a fill.
 */
const BlockFilled: IconType = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" width="1em" height="1em" {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6.4 6.4l11.2 11.2" />
  </svg>
)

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
  shield: MdOutlineShield, swipe: MdOutlineSwipeVertical, reels: MdOutlineSmartDisplay, timer: MdOutlineTimer, today: MdOutlineToday, tune: MdOutlineTune, timeline: MdOutlineViewTimeline, fit: MdOutlineFitScreen,
  refresh: MdRefresh, remove: MdRemove, search: MdSearch, star: MdStar, starO: MdStarBorder, starHalf: MdStarHalf,
  subdir: MdSubdirectoryArrowRight, down: MdTrendingDown, flat: MdTrendingFlat, up: MdTrendingUp, unfold: MdUnfoldMore,
  web: MdWeb, sync: MdOutlineSync, donut: MdOutlineDonutLarge, science: MdOutlineScience, warn: MdOutlineWarningAmber,
  flag: MdOutlineFlag, label: MdOutlineLabel, apps: MdApps, globe: MdPublic, video: MdOutlineVideoLibrary,
  touch: MdOutlineTouchApp, wifi: MdWifi, pause: MdPauseCircleOutline, play: MdPlayCircleOutline, camera: MdOutlinePhotoCamera, forum: MdOutlineForum, at: MdAlternateEmail,
  checkBox: MdCheckBox, checkBoxOff: MdCheckBoxOutlineBlank, checkBoxSome: MdIndeterminateCheckBox, move: MdDriveFileMove, group: MdOutlineGroups, link: MdOutlineLink, visibility: MdOutlineVisibility,
  call: MdOutlineCall, share: MdOutlineShare, key: MdOutlineKey, visibilityOff: MdOutlineVisibilityOff, bell: MdOutlineNotifications, sort: MdOutlineSort, cloudOff: MdOutlineCloudOff,
  arrowUp: MdArrowUpward, arrowDown: MdArrowDownward, reorder: MdOutlineSwapVert, error: MdOutlineErrorOutline, radioOn: MdRadioButtonChecked, radioOff: MdRadioButtonUnchecked,
  archive: MdOutlineArchive, unarchive: MdOutlineUnarchive, selectAll: MdSelectAll,
  // How time was rated (worth it or not): the Dashboard's colour-by-rating chip.
  worth: MdOutlineThumbsUpDown,
  // Filled, for the page you're on in the navigation.
  charging: MdOutlineBatteryChargingFull, power: MdPowerSettingsNew, backspace: MdBackspace,
  // The floating timer's own pills, filled as on the phone.
  timerFill: MdTimer, reelsFill: MdSmartDisplay, postsFill: MdViewAgenda,
  // The phone's permissions card.
  accessibility: MdOutlineAccessibilityNew, layers: MdOutlineLayers,
  dashboardFill: MdDashboard, bellFill: MdNotifications, groupFill: MdGroups, settingsFill: MdSettings, blockFill: BlockFilled,
} satisfies Record<string, IconType>

export type IconName = keyof typeof MAP

export function Icon({ name, size, className, style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  const C = MAP[name]
  return <C className={'icon' + (className ? ' ' + className : '')} style={size ? { width: size, height: size, ...style } : style} aria-hidden />
}
