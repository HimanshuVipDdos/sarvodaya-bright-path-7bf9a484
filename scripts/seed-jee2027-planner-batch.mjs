import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const PLANNER_HTML_PATH =
  'C:/Users/himan/.gemini/antigravity/brain/09de99f1-0d60-4fdd-b510-c2b6c86de857/.user_uploaded/media_1798295931542_c6bf6cf5.html';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL / VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&middot;/g, '·')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(str = '') {
  return decodeHtml(str.replace(/<[^>]+>/g, ' '));
}

function parseTimeRangeToMinutes(rangeStr) {
  const match = rangeStr.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const [, sh, sm, eh, em] = match.map(Number);
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) endMin += 24 * 60;
  return {
    startHH: String(sh).padStart(2, '0'),
    startMM: String(sm).padStart(2, '0'),
    endHH: String(Math.floor((endMin % 1440) / 60)).padStart(2, '0'),
    endMM: String(endMin % 60).padStart(2, '0'),
    durationMinutes: endMin - startMin,
  };
}

function subjectFromClass(cls) {
  if (cls.includes('r-phys')) return 'Physics';
  if (cls.includes('r-chem')) return 'Chemistry';
  if (cls.includes('r-math')) return 'Mathematics';
  return 'General';
}

function parsePlannerLectures(html) {
  const dayRegex = /<div class='day-card' id='day_(\d+)' data-date='([^']+)' data-type='([^']+)'>/g;
  const dayHeaders = [];
  let dm;
  while ((dm = dayRegex.exec(html)) !== null) {
    dayHeaders.push({
      index: dm.index,
      dayNum: Number(dm[1]),
      date: dm[2],
      type: dm[3],
    });
  }

  const lectures = [];
  for (let i = 0; i < dayHeaders.length; i++) {
    const curr = dayHeaders[i];
    const nextIdx = i + 1 < dayHeaders.length ? dayHeaders[i + 1].index : html.length;
    const chunk = html.slice(curr.index, nextIdx);

    const trRegex = /<tr class='([^']+)'>([\s\S]*?)<\/tr>/g;
    let tr;
    while ((tr = trRegex.exec(chunk)) !== null) {
      const rowClass = tr[1];
      const rowBody = tr[2];
      const ytMatch = rowBody.match(/href='(https:\/\/(?:www\.)?(?:youtube\.com\/watch\?[^']+|youtu\.be\/[^']+))'/);
      if (!ytMatch) continue;

      const youtubeUrl = decodeHtml(ytMatch[1]);
      const timeMatch = rowBody.match(/<td class='col-t'>([^<]+)<\/td>/);
      const timeInfo = timeMatch ? parseTimeRangeToMinutes(timeMatch[1]) : null;
      if (!timeInfo) continue;

      const strongMatch = rowBody.match(/<strong>([\s\S]*?)<\/strong>/);
      const partMatch = rowBody.match(/<b>(P\d+\/\d+)<\/b>/);
      const subTopicMatch = rowBody.match(/<span class='sub-topic'>([\s\S]*?)<\/span>/);
      const tagMatch = rowBody.match(/<span class='tag-mini[^']*'>([\s\S]*?)<\/span>/);

      const chapter = strongMatch ? stripTags(strongMatch[1]) : `Day ${curr.dayNum} Lecture`;
      const part = partMatch ? stripTags(partMatch[1]) : '';
      const subTopic = subTopicMatch ? stripTags(subTopicMatch[1]) : '';
      const tag = tagMatch ? stripTags(tagMatch[1]) : '';
      const subject = subjectFromClass(rowClass);

      const title = `Day ${curr.dayNum} · ${subject}: ${chapter}${part ? ` (${part})` : ''}`;
      const description = [
        tag ? `${tag}` : null,
        `Day ${curr.dayNum} scheduled live lecture (${curr.date}, ${timeInfo.startHH}:${timeInfo.startMM}–${timeInfo.endHH}:${timeInfo.endMM} IST).`,
        subTopic ? `Topics: ${subTopic}` : null,
      ]
        .filter(Boolean)
        .join(' • ');

      const scheduledAt = `${curr.date}T${timeInfo.startHH}:${timeInfo.startMM}:00+05:30`;
      const endAt = `${curr.date}T${timeInfo.endHH}:${timeInfo.endMM}:00+05:30`;

      lectures.push({
        dayNum: curr.dayNum,
        date: curr.date,
        subject,
        chapter,
        title,
        description,
        scheduledAt,
        endAt,
        durationMinutes: timeInfo.durationMinutes,
        youtubeUrl,
      });
    }
  }

  return { dayCount: dayHeaders.length, firstDate: dayHeaders[0]?.date, lastDate: dayHeaders[dayHeaders.length - 1]?.date, lectures };
}

async function main() {
  const html = fs.readFileSync(PLANNER_HTML_PATH, 'utf8');
  const { dayCount, firstDate, lastDate, lectures } = parsePlannerLectures(html);

  console.log(`Parsed ${dayCount} days (${firstDate} to ${lastDate}) and ${lectures.length} YouTube lecture blocks.`);

  const slug = 'jee-2027-master-planner-batch';
  const batchPayload = {
    title: 'JEE 2027 Master Batch (Main + Advanced)',
    slug,
    exam_category: 'JEE',
    description:
      'Complete 149-day day-wise JEE Main & Advanced 2027 live-scheduled mastery program (26 Dec 2026 – 23 May 2027). Every lecture is pre-scheduled with exact daily timings across Physics, Chemistry & Mathematics so Day 1 automatically goes live today and progresses seamlessly day by day inside Today’s Class.',
    duration: '149 Days (26 Dec 2026 – 23 May 2027)',
    fees_inr: 0,
    original_fees_inr: 4999,
    faculty: ['Physics Faculty', 'Chemistry Faculty', 'Mathematics Faculty'],
    features: [
      '149-Day Automatic Day-Wise Live Schedule',
      'Exact Timestamped Physics, Chemistry & Maths Lectures',
      'Auto-Start & Auto-End Today’s Class Dashboard Integration',
      'Complete JEE Main + Advanced Syllabus Coverage',
      'Recorded Lecture Library Access Anytime',
    ],
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
    starts_on: firstDate || '2026-12-26',
    is_active: true,
    is_featured: true,
  };

  // Upsert batch by slug
  const { data: existingBatch } = await supabase.from('batches').select('id').eq('slug', slug).maybeSingle();
  let batchId;
  if (existingBatch?.id) {
    const { data, error } = await supabase
      .from('batches')
      .update(batchPayload)
      .eq('id', existingBatch.id)
      .select('id, title, slug')
      .single();
    if (error) throw error;
    batchId = data.id;
    console.log('Updated existing batch:', data);
  } else {
    const { data, error } = await supabase
      .from('batches')
      .insert(batchPayload)
      .select('id, title, slug')
      .single();
    if (error) throw error;
    batchId = data.id;
    console.log('Created new batch:', data);
  }

  // Clean previous seeded rows for idempotency
  const { error: delLiveErr } = await supabase.from('live_classes').delete().eq('batch_id', batchId);
  if (delLiveErr) throw delLiveErr;
  const { error: delLecErr } = await supabase.from('lectures').delete().eq('batch_id', batchId);
  if (delLecErr) throw delLecErr;

  // Insert recorded/library lectures first
  const lectureRows = lectures.map((lec, idx) => ({
    batch_id: batchId,
    title: lec.title,
    description: lec.description,
    subject: lec.subject,
    chapter: lec.chapter,
    lecture_number: idx + 1,
    duration_minutes: lec.durationMinutes,
    video_url: lec.youtubeUrl,
    is_published: true,
  }));

  const insertedLectures = [];
  const CHUNK = 50;
  for (let i = 0; i < lectureRows.length; i += CHUNK) {
    const slice = lectureRows.slice(i, i + CHUNK);
    const { data, error } = await supabase.from('lectures').insert(slice).select('id');
    if (error) throw error;
    insertedLectures.push(...(data || []));
  }
  console.log(`Inserted ${insertedLectures.length} rows into lectures.`);

  // Insert live_classes with auto_start & auto_end enabled
  const liveRows = lectures.map((lec, idx) => ({
    batch_id: batchId,
    title: lec.title,
    description: lec.description,
    scheduled_at: lec.scheduledAt,
    end_at: lec.endAt,
    duration_minutes: lec.durationMinutes,
    is_live: false,
    auto_start: true,
    auto_end: true,
    youtube_url: lec.youtubeUrl,
    recorded_lecture_id: insertedLectures[idx]?.id || null,
  }));

  let insertedLiveCount = 0;
  for (let i = 0; i < liveRows.length; i += CHUNK) {
    const slice = liveRows.slice(i, i + CHUNK);
    const { data, error } = await supabase.from('live_classes').insert(slice).select('id');
    if (error) throw error;
    insertedLiveCount += (data || []).length;
  }
  console.log(`Inserted ${insertedLiveCount} rows into live_classes.`);

  const counts = lectures.reduce((acc, l) => {
    acc[l.subject] = (acc[l.subject] || 0) + 1;
    return acc;
  }, {});
  console.log('Subject breakdown:', counts);
  console.log('Done! Sample Day 1 class:', liveRows[0]);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
