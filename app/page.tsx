'use client'

import { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import {
  listSchedules,
  getSchedule,
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  triggerScheduleNow,
  deleteSchedule,
  createSchedule,
  cronToHuman,
  type Schedule,
  type ExecutionLog,
} from '@/lib/scheduler'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, ChevronDown, ChevronUp, Settings, RefreshCw, X, Plus, Send, AlertCircle, Check } from 'lucide-react'

// Constants from workflow state
const AGENT_ID = '698bcc0271cc26621aa010ed'
const SCHEDULE_ID = '698bcc0debe6fd87d1dcc0e9'

// Theme colors - Dashboard Pro Dark
const THEME_VARS = {
  '--background': '220 25% 7%',
  '--foreground': '220 15% 85%',
  '--card': '220 22% 10%',
  '--card-foreground': '220 15% 85%',
  '--popover': '220 22% 10%',
  '--popover-foreground': '220 15% 85%',
  '--primary': '220 80% 55%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '220 18% 16%',
  '--secondary-foreground': '220 15% 80%',
  '--muted': '220 15% 20%',
  '--muted-foreground': '220 12% 55%',
  '--accent': '160 70% 45%',
  '--accent-foreground': '0 0% 100%',
  '--destructive': '0 75% 55%',
  '--destructive-foreground': '0 0% 100%',
  '--border': '220 18% 18%',
  '--input': '220 15% 24%',
  '--ring': '220 80% 55%',
  '--radius': '0.125rem',
} as React.CSSProperties

// TypeScript interfaces from test response
interface StockAnalysis {
  ticker: string
  current_price: string
  price_change: string
  sentiment: string
  key_news: string
  analysis: string
}

interface AnalysisData {
  market_overview: string
  stock_analyses: StockAnalysis[]
  email_sent: boolean
  recipient: string
}

interface AnalysisResult {
  summary: string
  data: AnalysisData
}

interface AnalysisResponse {
  status: string
  result: AnalysisResult
  metadata: {
    agent_name: string
    timestamp: string
  }
}

interface HistoryEntry {
  id: string
  date: string
  sentiment: string
  summary: string
  data?: AnalysisData
}

// Common timezones
const TIMEZONES = [
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT)' },
  { value: 'America/Denver', label: 'America/Denver (MST/MDT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT)' },
  { value: 'America/Phoenix', label: 'America/Phoenix (MST - no DST)' },
  { value: 'America/Anchorage', label: 'America/Anchorage (AKST/AKDT)' },
  { value: 'Pacific/Honolulu', label: 'Pacific/Honolulu (HST)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEDT/AEST)' },
  { value: 'UTC', label: 'UTC' },
]

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]

// Helper: Get sentiment badge color
function getSentimentColor(sentiment: string): string {
  const s = sentiment.toLowerCase()
  if (s.includes('positive') || s.includes('bullish')) return 'bg-accent text-accent-foreground'
  if (s.includes('negative') || s.includes('bearish')) return 'bg-destructive text-destructive-foreground'
  return 'bg-muted text-muted-foreground'
}

// Helper: Get price change indicator
function getPriceChangeColor(change: string): string {
  if (change.includes('+')) return 'text-accent'
  if (change.includes('-')) return 'text-destructive'
  return 'text-muted-foreground'
}

export default function Home() {
  // State management
  const [watchlist, setWatchlist] = useState<string[]>(['AAPL', 'MSFT', 'GOOGL'])
  const [email, setEmail] = useState('user@example.com')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [newTicker, setNewTicker] = useState('')
  const [emailInput, setEmailInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisResponse | null>(null)
  const [analysisHistory, setAnalysisHistory] = useState<HistoryEntry[]>([])
  const [expandedStocks, setExpandedStocks] = useState<Set<string>>(new Set())
  const [selectedHistory, setSelectedHistory] = useState<HistoryEntry | null>(null)
  const [useSampleData, setUseSampleData] = useState(false)

  // Schedule state
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(true)
  const [scheduleLogs, setScheduleLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Schedule configuration state
  const [scheduleHour, setScheduleHour] = useState(7)
  const [scheduleMinute, setScheduleMinute] = useState(0)
  const [scheduleAmPm, setScheduleAmPm] = useState<'AM' | 'PM'>('AM')
  const [scheduleTimezone, setScheduleTimezone] = useState('America/New_York')
  const [scheduleFrequency, setScheduleFrequency] = useState<'daily' | 'weekdays' | 'weekends' | 'custom'>('daily')
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [saveError, setSaveError] = useState('')

  // Load saved preferences from localStorage
  useEffect(() => {
    const savedWatchlist = localStorage.getItem('watchlist')
    const savedEmail = localStorage.getItem('email')
    if (savedWatchlist) setWatchlist(JSON.parse(savedWatchlist))
    if (savedEmail) setEmail(savedEmail)
    setEmailInput(savedEmail || 'user@example.com')
  }, [])

  // Load schedule data
  useEffect(() => {
    loadScheduleData()
  }, [])

  // Load sample data when toggle is enabled
  useEffect(() => {
    if (useSampleData) {
      loadSampleData()
    } else {
      setLatestAnalysis(null)
      setAnalysisHistory([])
      setSelectedHistory(null)
    }
  }, [useSampleData])

  const loadSampleData = () => {
    // Sample data from test response
    const sampleResponse: AnalysisResponse = {
      status: 'success',
      result: {
        summary: 'Comprehensive analysis of AAPL and TSLA stocks, including recent price movements and market sentiments.',
        data: {
          market_overview: 'The overall market is showing a bullish trend with increasing optimism among investors, supported by recent economic data and strong earnings reports from major companies.',
          stock_analyses: [
            {
              ticker: 'AAPL',
              current_price: '$174.25',
              price_change: '+1.5% (Daily), +3.2% (Weekly), +5.4% (Monthly)',
              sentiment: 'Positive',
              key_news: 'Apple has announced strong sales performance and improved supply chain logistics, boosting investor confidence.',
              analysis: 'Technically, AAPL is trading above its 50-day moving average, indicating a strong upward trend. Fundamentals remain solid with continued revenue growth driven by new product launches.'
            },
            {
              ticker: 'TSLA',
              current_price: '$255.67',
              price_change: '+2.0% (Daily), +1.8% (Weekly), +6.1% (Monthly)',
              sentiment: 'Neutral to Positive',
              key_news: "Tesla's quarterly earnings surpassed analyst expectations, but concerns remain regarding competition in the EV market.",
              analysis: 'TSLA is approaching resistance levels near $260 but has strong buying momentum. Fundamental performance hinges on delivery growth and expansion strategies.'
            }
          ],
          email_sent: true,
          recipient: 'investor@example.com'
        }
      },
      metadata: {
        agent_name: 'Stock Analysis Agent',
        timestamp: new Date().toISOString()
      }
    }

    setLatestAnalysis(sampleResponse)

    // Generate sample history
    const history: HistoryEntry[] = [
      {
        id: '1',
        date: new Date(Date.now() - 86400000).toISOString(),
        sentiment: 'Bullish',
        summary: 'Strong performance across tech sector with AAPL leading gains',
        data: sampleResponse.result.data
      },
      {
        id: '2',
        date: new Date(Date.now() - 172800000).toISOString(),
        sentiment: 'Neutral',
        summary: 'Mixed signals as market consolidates recent gains',
      },
      {
        id: '3',
        date: new Date(Date.now() - 259200000).toISOString(),
        sentiment: 'Bullish',
        summary: 'Tech stocks rally on positive earnings outlook',
      }
    ]
    setAnalysisHistory(history)
  }

  const loadScheduleData = async () => {
    try {
      setScheduleLoading(true)
      const scheduleData = await getSchedule(SCHEDULE_ID)
      setSchedule(scheduleData)

      // Parse existing schedule to populate form
      if (scheduleData?.cron_expression && scheduleData?.timezone) {
        parseCronExpression(scheduleData.cron_expression)
        setScheduleTimezone(scheduleData.timezone)
      }

      // Load recent logs
      setLogsLoading(true)
      const logs = await getScheduleLogs(SCHEDULE_ID, 5)
      setScheduleLogs(logs)
      setLogsLoading(false)
    } catch (error) {
      console.error('Failed to load schedule:', error)
    } finally {
      setScheduleLoading(false)
    }
  }

  const parseCronExpression = (cron: string) => {
    // Parse cron expression: "minute hour * * day_of_week"
    const parts = cron.split(' ')
    if (parts.length >= 5) {
      const minute = parseInt(parts[0])
      const hour24 = parseInt(parts[1])
      const dayOfWeek = parts[4]

      // Convert 24-hour to 12-hour
      let hour12 = hour24
      let amPm: 'AM' | 'PM' = 'AM'
      if (hour24 === 0) {
        hour12 = 12
        amPm = 'AM'
      } else if (hour24 === 12) {
        hour12 = 12
        amPm = 'PM'
      } else if (hour24 > 12) {
        hour12 = hour24 - 12
        amPm = 'PM'
      } else {
        amPm = 'AM'
      }

      setScheduleHour(hour12)
      setScheduleMinute(minute)
      setScheduleAmPm(amPm)

      // Parse day of week
      if (dayOfWeek === '*') {
        setScheduleFrequency('daily')
      } else if (dayOfWeek === '1-5') {
        setScheduleFrequency('weekdays')
      } else if (dayOfWeek === '0,6' || dayOfWeek === '6,0') {
        setScheduleFrequency('weekends')
      } else {
        setScheduleFrequency('custom')
        const days = dayOfWeek.split(',').map(d => parseInt(d))
        setCustomDays(days)
      }
    }
  }

  const generateCronExpression = () => {
    // Convert 12-hour to 24-hour
    let hour24 = scheduleHour
    if (scheduleAmPm === 'PM' && scheduleHour !== 12) hour24 += 12
    if (scheduleAmPm === 'AM' && scheduleHour === 12) hour24 = 0

    const minute = scheduleMinute

    switch (scheduleFrequency) {
      case 'daily':
        return `${minute} ${hour24} * * *`
      case 'weekdays':
        return `${minute} ${hour24} * * 1-5`
      case 'weekends':
        return `${minute} ${hour24} * * 0,6`
      case 'custom':
        return `${minute} ${hour24} * * ${customDays.sort((a, b) => a - b).join(',')}`
      default:
        return `${minute} ${hour24} * * *`
    }
  }

  const getScheduleDescription = () => {
    const timeStr = `${scheduleHour}:${scheduleMinute.toString().padStart(2, '0')} ${scheduleAmPm}`

    let freqStr = ''
    switch (scheduleFrequency) {
      case 'daily':
        freqStr = 'Every day'
        break
      case 'weekdays':
        freqStr = 'Weekdays (Mon-Fri)'
        break
      case 'weekends':
        freqStr = 'Weekends (Sat-Sun)'
        break
      case 'custom':
        const dayLabels = customDays.sort((a, b) => a - b).map(d => WEEKDAYS.find(w => w.value === d)?.label).filter(Boolean)
        freqStr = `Custom (${dayLabels.join(', ')})`
        break
    }

    return `${freqStr} at ${timeStr} (${scheduleTimezone})`
  }

  const handleAddTicker = () => {
    if (newTicker && !watchlist.includes(newTicker.toUpperCase())) {
      const updated = [...watchlist, newTicker.toUpperCase()]
      setWatchlist(updated)
      localStorage.setItem('watchlist', JSON.stringify(updated))
      setNewTicker('')
    }
  }

  const handleRemoveTicker = (ticker: string) => {
    const updated = watchlist.filter(t => t !== ticker)
    setWatchlist(updated)
    localStorage.setItem('watchlist', JSON.stringify(updated))
  }

  const handleSaveSettings = async () => {
    setIsSaving(true)
    setSaveSuccess(false)
    setSaveError('')

    try {
      // Save watchlist and email to localStorage
      localStorage.setItem('watchlist', JSON.stringify(watchlist))
      localStorage.setItem('email', emailInput)
      setEmail(emailInput)

      // Update schedule configuration
      const cronExpression = generateCronExpression()
      const message = `Analyze my stock portfolio with these tickers: ${watchlist.join(', ')}. Send the analysis to ${emailInput}`

      // Delete old schedule
      await deleteSchedule(SCHEDULE_ID)

      // Create new schedule with updated settings
      await createSchedule({
        agent_id: AGENT_ID,
        cron_expression: cronExpression,
        timezone: scheduleTimezone,
        message: message,
        max_retries: 3,
        retry_delay: 300
      })

      // Reload schedule data
      await loadScheduleData()

      setSaveSuccess(true)
      setTimeout(() => {
        setSaveSuccess(false)
        setSettingsOpen(false)
      }, 2000)
    } catch (error) {
      console.error('Error updating settings:', error)
      setSaveError('Failed to update schedule settings. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRunAnalysis = async () => {
    setLoading(true)
    try {
      const message = `Analyze my stock portfolio with these tickers: ${watchlist.join(', ')}. Send the analysis to ${email}`
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success && result.response) {
        const analysisResponse = result.response as AnalysisResponse
        setLatestAnalysis(analysisResponse)

        // Add to history
        const historyEntry: HistoryEntry = {
          id: Date.now().toString(),
          date: new Date().toISOString(),
          sentiment: analysisResponse?.result?.data?.market_overview?.includes('bullish') ? 'Bullish' : 'Neutral',
          summary: analysisResponse?.result?.summary ?? 'Analysis complete',
          data: analysisResponse?.result?.data
        }
        setAnalysisHistory([historyEntry, ...analysisHistory])
      }
    } catch (error) {
      console.error('Analysis failed:', error)
    } finally {
      setLoading(false)
    }
  }

  const toggleStockExpanded = (ticker: string) => {
    const newExpanded = new Set(expandedStocks)
    if (newExpanded.has(ticker)) {
      newExpanded.delete(ticker)
    } else {
      newExpanded.add(ticker)
    }
    setExpandedStocks(newExpanded)
  }

  const handlePauseResume = async () => {
    if (!schedule) return

    try {
      setActionLoading('pause-resume')
      if (schedule.is_active) {
        await pauseSchedule(SCHEDULE_ID)
      } else {
        await resumeSchedule(SCHEDULE_ID)
      }
      await loadScheduleData()
    } catch (error) {
      console.error('Failed to toggle schedule:', error)
    } finally {
      setActionLoading(null)
    }
  }

  const handleTriggerNow = async () => {
    try {
      setActionLoading('trigger')
      await triggerScheduleNow(SCHEDULE_ID)
      setTimeout(() => loadScheduleData(), 2000)
    } catch (error) {
      console.error('Failed to trigger schedule:', error)
    } finally {
      setActionLoading(null)
    }
  }

  const toggleCustomDay = (day: number) => {
    if (customDays.includes(day)) {
      setCustomDays(customDays.filter(d => d !== day))
    } else {
      setCustomDays([...customDays, day])
    }
  }

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background text-foreground font-sans">
      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-medium tracking-tight" style={{ lineHeight: '1.3' }}>
              Stock Portfolio Analysis Assistant
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Automated daily market insights delivered to your inbox
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Sample Data</span>
              <button
                onClick={() => setUseSampleData(!useSampleData)}
                className={`relative inline-flex h-6 w-11 items-center rounded-sm transition-colors ${
                  useSampleData ? 'bg-primary' : 'bg-input'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-sm bg-white transition-transform ${
                    useSampleData ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSettingsOpen(!settingsOpen)}
              className="gap-2"
            >
              <Settings className="h-4 w-4" />
              Settings
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6">
          {/* Main Column (70%) */}
          <div className="space-y-6">
            {/* Latest Analysis Card */}
            {latestAnalysis ? (
              <Card className="border border-border">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg font-medium" style={{ lineHeight: '1.3' }}>
                        Latest Analysis
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {latestAnalysis?.metadata?.timestamp
                          ? new Date(latestAnalysis.metadata.timestamp).toLocaleString()
                          : 'Recent'}
                      </CardDescription>
                    </div>
                    <Badge className={getSentimentColor(latestAnalysis?.result?.data?.market_overview ?? '')}>
                      {latestAnalysis?.result?.data?.market_overview?.toLowerCase().includes('bullish')
                        ? 'Bullish'
                        : latestAnalysis?.result?.data?.market_overview?.toLowerCase().includes('bearish')
                        ? 'Bearish'
                        : 'Neutral'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Market Overview */}
                  <div className="bg-secondary/50 border border-border p-4 rounded-sm">
                    <h4 className="text-sm font-medium mb-2">Market Overview</h4>
                    <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                      {latestAnalysis?.result?.data?.market_overview ?? 'No market overview available'}
                    </p>
                  </div>

                  {/* Summary */}
                  <div>
                    <h4 className="text-sm font-medium mb-2">Summary</h4>
                    <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                      {latestAnalysis?.result?.summary ?? 'No summary available'}
                    </p>
                  </div>

                  {/* Email Status */}
                  {latestAnalysis?.result?.data?.email_sent && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Badge variant="outline" className="gap-1">
                        <span className="h-2 w-2 rounded-full bg-accent" />
                        Email sent to {latestAnalysis?.result?.data?.recipient ?? 'recipient'}
                      </Badge>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card className="border border-border">
                <CardContent className="py-12 text-center">
                  <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">No Analysis Available</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Enable Sample Data or run a manual analysis to see results
                  </p>
                  <Button onClick={handleRunAnalysis} disabled={loading} className="gap-2">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Run Analysis Now
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Stock Summary Cards */}
            {latestAnalysis && Array.isArray(latestAnalysis?.result?.data?.stock_analyses) && (
              <div className="space-y-3">
                <h3 className="text-base font-medium">Stock Analyses</h3>
                <div className="grid gap-3">
                  {latestAnalysis.result.data.stock_analyses.map((stock) => (
                    <Card key={stock.ticker} className="border border-border">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <CardTitle className="text-base font-medium">{stock.ticker}</CardTitle>
                              <Badge className={getSentimentColor(stock.sentiment)}>
                                {stock.sentiment}
                              </Badge>
                            </div>
                            <div className="flex items-baseline gap-3">
                              <span className="text-2xl font-medium">{stock.current_price}</span>
                              <span className={`text-sm font-medium ${getPriceChangeColor(stock.price_change)}`}>
                                {stock.price_change.split(',')[0]}
                              </span>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleStockExpanded(stock.ticker)}
                          >
                            {expandedStocks.has(stock.ticker) ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </CardHeader>
                      {expandedStocks.has(stock.ticker) && (
                        <CardContent className="pt-0 space-y-3">
                          <Separator />
                          <div>
                            <h5 className="text-sm font-medium mb-1">Price Change</h5>
                            <p className="text-sm text-muted-foreground">{stock.price_change}</p>
                          </div>
                          <div>
                            <h5 className="text-sm font-medium mb-1">Key News</h5>
                            <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                              {stock.key_news}
                            </p>
                          </div>
                          <div>
                            <h5 className="text-sm font-medium mb-1">Analysis</h5>
                            <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                              {stock.analysis}
                            </p>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Schedule Management Section */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-lg font-medium">Schedule Management</CardTitle>
                <CardDescription>
                  {getScheduleDescription()}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {scheduleLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : schedule ? (
                  <>
                    {/* Status and Controls */}
                    <div className="flex items-center justify-between p-4 bg-secondary/50 border border-border rounded-sm">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium">Status:</span>
                          <Badge variant={schedule.is_active ? 'default' : 'secondary'}>
                            {schedule.is_active ? 'Active' : 'Paused'}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {schedule?.cron_expression ? cronToHuman(schedule.cron_expression) : getScheduleDescription()}
                        </p>
                        {schedule?.next_run && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Next run: {new Date(schedule.next_run).toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handlePauseResume}
                          disabled={actionLoading === 'pause-resume'}
                        >
                          {actionLoading === 'pause-resume' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : schedule.is_active ? (
                            'Pause'
                          ) : (
                            'Resume'
                          )}
                        </Button>
                        <Button
                          variant="default"
                          size="sm"
                          onClick={handleTriggerNow}
                          disabled={actionLoading === 'trigger'}
                          className="gap-2"
                        >
                          {actionLoading === 'trigger' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <RefreshCw className="h-4 w-4" />
                              Run Now
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Run History */}
                    <div>
                      <h4 className="text-sm font-medium mb-2">Recent Executions</h4>
                      {logsLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : Array.isArray(scheduleLogs) && scheduleLogs.length > 0 ? (
                        <div className="space-y-2">
                          {scheduleLogs.slice(0, 5).map((log) => (
                            <div
                              key={log.execution_id}
                              className="flex items-center justify-between p-3 bg-secondary/30 border border-border rounded-sm"
                            >
                              <div className="flex-1">
                                <p className="text-sm">
                                  {log?.executed_at ? new Date(log.executed_at).toLocaleString() : 'Recent'}
                                </p>
                                {log?.error && (
                                  <p className="text-xs text-destructive mt-1">{log.error}</p>
                                )}
                              </div>
                              <Badge variant={log?.status === 'success' ? 'default' : 'destructive'}>
                                {log?.status ?? 'pending'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No execution history yet</p>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Failed to load schedule data</p>
                )}
              </CardContent>
            </Card>

            {/* Analysis History */}
            {analysisHistory.length > 0 && (
              <Card className="border border-border">
                <CardHeader>
                  <CardTitle className="text-lg font-medium">Analysis History</CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[300px]">
                    <div className="space-y-2">
                      {analysisHistory.map((entry) => (
                        <button
                          key={entry.id}
                          onClick={() => setSelectedHistory(entry)}
                          className="w-full text-left p-3 bg-secondary/30 border border-border rounded-sm hover:bg-secondary/50 transition-colors"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium">
                              {new Date(entry.date).toLocaleDateString()}
                            </span>
                            <Badge className={getSentimentColor(entry.sentiment)}>
                              {entry.sentiment}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                            {entry.summary}
                          </p>
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar (30%) */}
          <div className="space-y-6">
            {/* Watchlist Card */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-base font-medium">Watchlist</CardTitle>
                <CardDescription>Tracked tickers</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {watchlist.map((ticker) => (
                    <Badge key={ticker} variant="secondary" className="gap-1 px-3 py-1">
                      {ticker}
                    </Badge>
                  ))}
                </div>
                {watchlist.length === 0 && (
                  <p className="text-sm text-muted-foreground">No tickers added</p>
                )}
              </CardContent>
            </Card>

            {/* Portfolio Overview */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-base font-medium">Portfolio Overview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Tracked Stocks</span>
                  <span className="text-sm font-medium">{watchlist.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Email Delivery</span>
                  <span className="text-sm font-medium">{email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Schedule</span>
                  <span className="text-sm font-medium">{`${scheduleHour}:${scheduleMinute.toString().padStart(2, '0')} ${scheduleAmPm}`}</span>
                </div>
              </CardContent>
            </Card>

            {/* Agent Status */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-base font-medium">Agent Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-accent" />
                      <span className="text-sm">Stock Analysis Agent</span>
                    </div>
                    <Badge variant="outline" className="text-xs">Active</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground pl-4">
                    Perplexity • sonar-reasoning-pro
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Settings Drawer */}
      {settingsOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl border border-border max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-medium">Settings</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Watchlist Manager */}
              <div>
                <h4 className="text-sm font-medium mb-3">Manage Watchlist</h4>
                <div className="flex gap-2 mb-3">
                  <Input
                    placeholder="Enter ticker (e.g., AAPL)"
                    value={newTicker}
                    onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddTicker()}
                    className="flex-1"
                  />
                  <Button onClick={handleAddTicker} size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {watchlist.map((ticker) => (
                    <Badge key={ticker} variant="secondary" className="gap-2 px-3 py-1.5">
                      {ticker}
                      <button
                        onClick={() => handleRemoveTicker(ticker)}
                        className="hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Email Configuration */}
              <div>
                <h4 className="text-sm font-medium mb-3">Email Configuration</h4>
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Analysis reports will be sent to this email address
                </p>
              </div>

              <Separator />

              {/* Schedule Configuration */}
              <div>
                <h4 className="text-sm font-medium mb-3">Schedule Configuration</h4>

                {/* Time Picker */}
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm text-muted-foreground mb-2 block">Run Time</Label>
                    <div className="flex items-center gap-2">
                      <Select value={scheduleHour.toString()} onValueChange={(v) => setScheduleHour(parseInt(v))}>
                        <SelectTrigger className="w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                            <SelectItem key={h} value={h.toString()}>{h}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="text-sm">:</span>
                      <Select value={scheduleMinute.toString()} onValueChange={(v) => setScheduleMinute(parseInt(v))}>
                        <SelectTrigger className="w-20">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[0, 15, 30, 45].map((m) => (
                            <SelectItem key={m} value={m.toString()}>{m.toString().padStart(2, '0')}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-1 ml-2">
                        <Button
                          variant={scheduleAmPm === 'AM' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setScheduleAmPm('AM')}
                          className="w-14"
                        >
                          AM
                        </Button>
                        <Button
                          variant={scheduleAmPm === 'PM' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setScheduleAmPm('PM')}
                          className="w-14"
                        >
                          PM
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Timezone Selector */}
                  <div>
                    <Label className="text-sm text-muted-foreground mb-2 block">Timezone</Label>
                    <Select value={scheduleTimezone} onValueChange={setScheduleTimezone}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIMEZONES.map((tz) => (
                          <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Frequency Selector */}
                  <div>
                    <Label className="text-sm text-muted-foreground mb-2 block">Frequency</Label>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="frequency"
                          checked={scheduleFrequency === 'daily'}
                          onChange={() => setScheduleFrequency('daily')}
                          className="w-4 h-4 accent-primary"
                        />
                        <span className="text-sm">Every Day</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="frequency"
                          checked={scheduleFrequency === 'weekdays'}
                          onChange={() => setScheduleFrequency('weekdays')}
                          className="w-4 h-4 accent-primary"
                        />
                        <span className="text-sm">Weekdays Only (Mon-Fri)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="frequency"
                          checked={scheduleFrequency === 'weekends'}
                          onChange={() => setScheduleFrequency('weekends')}
                          className="w-4 h-4 accent-primary"
                        />
                        <span className="text-sm">Weekends Only (Sat-Sun)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="frequency"
                          checked={scheduleFrequency === 'custom'}
                          onChange={() => setScheduleFrequency('custom')}
                          className="w-4 h-4 accent-primary"
                        />
                        <span className="text-sm">Custom Days</span>
                      </label>
                    </div>
                  </div>

                  {/* Custom Day Selector */}
                  {scheduleFrequency === 'custom' && (
                    <div className="pl-6">
                      <Label className="text-sm text-muted-foreground mb-2 block">Select Days</Label>
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAYS.map((day) => (
                          <Button
                            key={day.value}
                            variant={customDays.includes(day.value) ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => toggleCustomDay(day.value)}
                            className="w-14"
                          >
                            {day.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Schedule Preview */}
                  <div className="bg-secondary/30 border border-border p-3 rounded-sm">
                    <p className="text-xs text-muted-foreground mb-1">Schedule Preview</p>
                    <p className="text-sm font-medium">{getScheduleDescription()}</p>
                  </div>
                </div>
              </div>

              {/* Success/Error Messages */}
              {saveSuccess && (
                <div className="bg-accent/10 border border-accent/20 p-3 rounded-sm flex items-center gap-2">
                  <Check className="h-4 w-4 text-accent" />
                  <span className="text-sm text-accent">Settings saved successfully!</span>
                </div>
              )}
              {saveError && (
                <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-sm flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-destructive" />
                  <span className="text-sm text-destructive">{saveError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 justify-end pt-4">
                <Button variant="outline" onClick={() => setSettingsOpen(false)} disabled={isSaving}>
                  Cancel
                </Button>
                <Button onClick={handleSaveSettings} disabled={isSaving} className="gap-2">
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Settings'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* History Detail Modal */}
      {selectedHistory && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl border border-border max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-medium">
                    Analysis from {new Date(selectedHistory.date).toLocaleDateString()}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {selectedHistory.summary}
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedHistory(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {selectedHistory.data ? (
                <div className="space-y-4">
                  <div className="bg-secondary/50 border border-border p-4 rounded-sm">
                    <h4 className="text-sm font-medium mb-2">Market Overview</h4>
                    <p className="text-sm text-muted-foreground" style={{ lineHeight: '1.3' }}>
                      {selectedHistory.data.market_overview}
                    </p>
                  </div>
                  {Array.isArray(selectedHistory.data.stock_analyses) && (
                    <div className="space-y-3">
                      {selectedHistory.data.stock_analyses.map((stock) => (
                        <div key={stock.ticker} className="border border-border p-4 rounded-sm">
                          <div className="flex items-center justify-between mb-3">
                            <h5 className="font-medium">{stock.ticker}</h5>
                            <Badge className={getSentimentColor(stock.sentiment)}>
                              {stock.sentiment}
                            </Badge>
                          </div>
                          <div className="space-y-2 text-sm">
                            <div>
                              <span className="text-muted-foreground">Price: </span>
                              <span className="font-medium">{stock.current_price}</span>
                              <span className={`ml-2 ${getPriceChangeColor(stock.price_change)}`}>
                                {stock.price_change.split(',')[0]}
                              </span>
                            </div>
                            <p className="text-muted-foreground" style={{ lineHeight: '1.3' }}>
                              {stock.analysis}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No detailed data available</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
