'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"

export function KeyInputForm() {
  const t = useTranslations('check')
  const tCandidate = useTranslations('candidate')
  const [key, setKey] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    try {
      router.push(`/check?key=${encodeURIComponent(key)}`)
    } catch (error) {
      console.error('Error navigating:', error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="secretKey" className="text-sm font-medium text-gray-700">
          {tCandidate('votingKey')}
        </label>
        <Input
          id="secretKey"
          type="text"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={tCandidate('keyPlaceholder')}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 font-code text-base tracking-wider"
          required
        />
      </div>
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={isLoading}>
        {isLoading && <Loader2 className="animate-spin" />}
        {isLoading ? t('checking') : t('checkStatus')}
      </Button>
    </form>
  )
}
