# Voice Notes Feature Guide

## Overview

The voice notes feature allows users to record audio directly within notes, automatically transcribing speech to text using OpenAI's Whisper API. Audio files are stored in a private Cloudflare R2 bucket and served through `/api/audio/<key>`, which checks ownership and redirects to a short-lived signed URL.

## Setup Requirements

### 1. Environment Variables

Add to your `.env` file:

```env
# Required: OpenAI API key for Whisper transcription
OPENAI_API_KEY=sk-...

# Required: Cloudflare R2 for audio storage (private bucket)
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=notely-audio
```

**Getting R2 credentials:**
1. In the Cloudflare dashboard, go to R2 → Manage API tokens → Create API token
2. Choose Object Read & Write, scoped to the `notely-audio` bucket
3. Copy the Access Key ID and Secret Access Key

### 2. Database Migration

The database schema has already been updated with audio fields. Ensure your database is synced:

```bash
npx prisma migrate dev
# or if you have issues:
npx prisma migrate reset
```

### 3. Install Dependencies

Dependencies are already installed in `package.json`:
- `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` - R2 audio storage and signed URLs
- `openai` - Whisper API integration

## How It Works

### Recording Flow

1. **User clicks "Voice Note" button** in the note editor
2. **Browser requests microphone permission** (first time only)
3. **Recording starts** with real-time waveform visualization
4. **User can preview** the recording before transcription
5. **Transcription is triggered** by clicking "Transcribe"
6. **Audio uploads to R2** and Whisper processes it
7. **Transcribed text is added** to the note content
8. **Audio metadata is saved** with the note

### Technical Architecture

```
User → MediaRecorder API → VoiceNoteRecorder Component
                                    ↓
                            /api/ai/transcribe
                                    ↓
                      Cloudflare R2 ← → OpenAI Whisper
                                    ↓
                        Transcription + Audio URL
                                    ↓
                            Note Editor (updates content)
                                    ↓
                            /api/notes (saves to DB)
```

## Component Structure

### 1. VoiceNoteRecorder (`src/components/notes/voice-note-recorder.tsx`)

**Features:**
- Records audio using browser MediaRecorder API
- Real-time waveform visualization (40 bars)
- Format detection (WebM/MP4 fallback)
- 10-minute maximum duration
- Audio preview playback
- Calls transcription API

**Props:**
```typescript
{
  onTranscriptionComplete: (data: {
    transcription: string;
    audioUrl: string;
    audioSize: number;
    audioDuration: number;
  }) => void;
  onCancel?: () => void;
}
```

### 2. AudioPlayer (`src/components/notes/audio-player.tsx`)

**Features:**
- Play/pause controls
- Progress bar with seek functionality
- Volume control and mute toggle
- Download button
- Duration display
- Matches Editorial design system

**Props:**
```typescript
{
  audioUrl: string;
  duration?: number;
  className?: string;
}
```

### 3. API Route (`src/app/api/ai/transcribe/route.ts`)

**Endpoint:** `POST /api/ai/transcribe`

**Request:** FormData with `audio` file

**Validations:**
- Max file size: 10MB
- Allowed formats: WebM, MP4, MP3, WAV, OGG
- Authenticated user required

**Response:**
```json
{
  "transcription": "Transcribed text...",
  "language": "en",
  "audioUrl": "/api/audio/voice-notes/<userId>/<timestamp>-<uuid>.webm",
  "audioSize": 1234567,
  "audioDuration": 45.2
}
```

## Database Schema

Audio fields added to `Note` model:

```prisma
model Note {
  // ... existing fields
  audioUrl           String?
  audioSize          Int?
  audioDuration      Float?
  transcriptionStatus String? @default("none")
}
```

**transcriptionStatus values:**
- `"none"` - No audio attached
- `"pending"` - Audio uploaded, transcription in progress
- `"completed"` - Transcription finished
- `"failed"` - Transcription error

## Testing Checklist

### Basic Functionality
- [ ] Click "Voice Note" button to open recorder
- [ ] Grant microphone permission
- [ ] Recording starts and waveform animates
- [ ] Stop recording after a few seconds
- [ ] Preview plays audio correctly
- [ ] Click "Transcribe" to process
- [ ] Transcription appears in note content
- [ ] Audio player shows below summary
- [ ] Save note with audio metadata
- [ ] Reload page - audio player still works

### Edge Cases
- [ ] Cancel recording (audio should not be saved)
- [ ] Record for 10 minutes (should hit limit)
- [ ] Record with no speech (should return empty/minimal text)
- [ ] Network error during upload (should show error toast)
- [ ] Invalid audio format (should show validation error)
- [ ] Large file size >10MB (should reject)

### Browser Compatibility
- [ ] Chrome/Edge (WebM with Opus)
- [ ] Safari (MP4 with AAC)
- [ ] Firefox (WebM with Opus)

## Costs & Limits

### OpenAI Whisper API
- **Model:** `whisper-1`
- **Cost:** $0.006 per minute
- **Example:** 5-minute recording = $0.03

### Cloudflare R2 Storage
- **Egress:** free
- **Storage:** first 10GB/month free
- **Audio file size:** ~100KB per minute (WebM with Opus)

### Recommendations
- Limit recordings to 10 minutes (enforced)
- Average note: 2-3 minutes = ~$0.015 per voice note
- 1000 voice notes/month = ~$15-20

## Troubleshooting

### "Microphone permission denied"
- Check browser permissions: Settings → Privacy → Microphone
- Ensure HTTPS or localhost (required for MediaRecorder)

### "Failed to transcribe audio"
- Verify `OPENAI_API_KEY` is set correctly
- Check OpenAI account has credits
- Ensure audio file is valid format

### "Failed to upload audio"
- Verify all `R2_*` variables are set correctly
- Check the R2 token has Object Read & Write on the bucket
- Ensure file size is under 10MB

### "Audio player not working"
- Check `/api/audio/...` returns a 302 for the note's owner (404 means the key is not under their user)
- Verify browser supports audio format
- Check browser console for errors

## Future Enhancements

- [ ] Add speaker diarization (identify multiple speakers)
- [ ] Support custom vocabulary for better accuracy
- [ ] Add language selection (Whisper supports 50+ languages)
- [ ] Implement streaming transcription for real-time feedback
- [ ] Add voice note search (search within transcriptions)
- [ ] Create voice note library/gallery view
- [ ] Add timestamps to transcription segments
- [ ] Support editing transcription text
- [ ] Add background noise reduction
- [ ] Implement offline recording with queue sync

## Example Usage

### Creating a Voice Note

```typescript
// In note editor
<VoiceNoteRecorder
  onTranscriptionComplete={(data) => {
    // Add transcription to note content
    setContent([
      ...content,
      { type: "p", children: [{ text: data.transcription }] }
    ]);
    
    // Save audio metadata
    setAudioUrl(data.audioUrl);
    setAudioSize(data.audioSize);
    setAudioDuration(data.audioDuration);
    setTranscriptionStatus("completed");
    
    // Trigger save
    setHasChanges(true);
  }}
  onCancel={() => setShowVoiceRecorder(false)}
/>
```

### Displaying Audio

```typescript
// In note editor or note card
{audioUrl && (
  <AudioPlayer 
    audioUrl={audioUrl} 
    duration={audioDuration} 
  />
)}
```

## Design Decisions

### Why a private R2 bucket?
- Voice notes are personal, so nothing is publicly reachable by URL
- Ownership is enforced by the key prefix (`voice-notes/<userId>/`)
- S3-compatible API with free egress

### Why Whisper?
- State-of-the-art accuracy
- Supports 50+ languages
- Handles accents and background noise well
- Cost-effective for most use cases

### Why MediaRecorder?
- Native browser API (no external dependencies)
- Efficient compression (WebM/Opus)
- Low memory footprint
- Real-time audio processing

---

**Implementation Date:** January 2026  
**Status:** ✅ Complete and Ready for Testing
