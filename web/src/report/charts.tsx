// Raw events as usage rows, so the timeline can categorize them like the reports do.
import type { UsageRow } from '../../../shared/model'
import type { RawEvent } from '../data'

export function eventRow(e: RawEvent): UsageRow {
  return { device_id: e.device_id, source: e.source, app: e.app, app_name: e.app_name, domain: e.domain, title: e.title, url: e.url, seconds: e.duration_s, day: 'd' }
}
