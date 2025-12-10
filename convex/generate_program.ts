import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

/* ============================================================
   FAST PARSING HELPERS
============================================================ */

function wordsToNumber(text: string): number | null {
  if (!text) return null;
  const digits = text.match(/(\d+(\.\d+)?)/);
  if (digits) return Math.round(Number(digits[1]));

  const map: Record<string, number> = {
    zero:0, one:1, two:2, three:3, four:4, five:5,
    six:6, seven:7, eight:8, nine:9, ten:10,
    eleven:11, twelve:12, thirteen:13, fourteen:14,
    fifteen:15, sixteen:16, seventeen:17, eighteen:18,
    nineteen:19, twenty:20, thirty:30, forty:40,
    fifty:50, sixty:60, seventy:70, eighty:80,
    ninety:90, hundred:100, thousand:1000
  };

  let total = 0, current = 0;
  for (const t of text.toLowerCase().split(/\s+/)) {
    if (map[t] !== undefined) {
      const val = map[t];
      if (val === 100 || val === 1000) current = (current || 1) * val;
      else current += val;
    }
  }
  return total || null;
}

function parseHeight(raw: string): number | null {
  if (!raw) return null;
  raw = raw.toLowerCase();

  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }

  const cm = raw.match(/(\d+)\s*cm/);
  if (cm) return Number(cm[1]);

  const ft = raw.match(/(\d+)\s*(ft|')\s*(\d+)?/);
  if (ft) {
    const feet = Number(ft[1]);
    const inches = Number(ft[3] || 0);
    return Math.round((feet * 12 + inches) * 2.54);
  }

  const w = wordsToNumber(raw);
  if (w && w <= 8) return Math.round(w * 30.48);

  return null;
}

function parseWeight(raw: string): number | null {
  if (!raw) return null;
  raw = raw.toLowerCase();

  const kg = raw.match(/(\d+)\s*kg/);
  if (kg) return Number(kg[1]);

  const lb = raw.match(/(\d+)\s*(lb|pound)/);
  if (lb) return Math.round(Number(lb[1]) * 0.453592);

  const d = raw.match(/(\d+)/);
  if (d) return Number(d[1]);

  return wordsToNumber(raw);
}

/* ============================================================
   SANITIZER — FIX NULL VALUES FROM AI
============================================================ */

function sanitizePlan(aiData: any) {
  for (const ex of aiData.workoutPlan.exercises) {
    for (const r of ex.routines) {
      if (r.duration === null) r.duration = undefined;
      if (r.description === null) r.description = "";
      if (!Array.isArray(r.exercises)) r.exercises = [];
    }
  }
  return aiData;
}

/* ============================================================
   AI REQUEST (DeepSeek)
============================================================ */

async function generateAIPlan(prompt: string) {
  console.log("🤖 Sending to OpenRouter (DeepSeek)…");

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "deepseek/deepseek-chat",
      response_format: { type: "json_object" },
      max_tokens: 4096,
      messages: [
        {
          role: "system",
          content: `
         The user will provide a "fitness_level" which can be "beginner", "intermediate", or "advanced" and a "goal".
Create a weekly workout and diet plan based on their goal and fitness_level. Keep output inside this exact JSON:

{
 "workoutPlan":{
  "schedule":["Day 1"],
  "exercises":[
    {
      "day":"Day 1",
      "routines":[
        {
          "name":"",
          "sets":0,
          "reps":0,
          "duration":"",
          "description":"",
          "exercises":[]
        }
      ]
    }
  ]
 },
 "dietPlan":{
  "dailyCalories":0,
  "meals":[
    {
      "name":"",
      "foods":[""]
    }
  ],
  "proteinTarget":0
 }
}

Fill all fields. For workouts, generate 5-6 exercises per day, scaled to user fitness_level (volume/intensity). Keep names and descriptions short. Provide a simple diet with calories, meals, and protein target.
for intermideate/advanced users: Do not include Upper/lower split, and IF you decide to use push/pull/legs split, try using PPL + specialization cycles(e.g., extra arm day).
`
        },
        { role: "user", content: prompt }
      ]
    })
  });

  const json = await response.json();
  console.log("🤖 AI RAW:", json);

  const content = json.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("AI returned empty content");
  }

  return JSON.parse(content);
}

/* ============================================================
   HTTP ACTION ENDPOINT
============================================================ */

export const POST = httpAction(async (ctx, request) => {
  console.log("🚀 NEW REQUEST");

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  console.log("📥 BODY:", body);

  const {
    full_name,
    user_id,
    age: rawAge,
    height: rawHeight,
    weight: rawWeight,
    goal,
    workout_days: rawWorkoutDays,
    fitness_level,
    allergies,
    diet_preference
  } = body;

  const age = Number(rawAge) || wordsToNumber(rawAge);
  const heightCm = parseHeight(rawHeight);
  const weightKg = parseWeight(rawWeight);
const workoutDaysRaw =
  Number(rawWorkoutDays) ||
  wordsToNumber(rawWorkoutDays) ||
  3;
  const missing: string[] = [];
  if (!full_name) missing.push("full_name");
  if (!user_id) missing.push("user_id");
  if (!age) missing.push("age");
  if (!heightCm) missing.push("height");
  if (!weightKg) missing.push("weight");
  if (!goal) missing.push("goal");
  if (!workoutDaysRaw) missing.push("workout_days");
  if (!fitness_level) missing.push("fitness_level");

  if (missing.length) {
    return new Response(JSON.stringify({ error: "Missing: " + missing.join(", ") }), { status: 400 });
  }

  const safeDays = Math.max(1, Math.min(6, workoutDaysRaw));

  const prompt = JSON.stringify({
    full_name,
    age,
    heightCm,
    weightKg,
    goal,
    fitness_level,
    allergies: allergies || "none",
    diet_preference: diet_preference || "none",
    workout_days: safeDays
  });

  console.log("📤 PROMPT:", prompt);

  let aiData;
  try {
    aiData = sanitizePlan(await generateAIPlan(prompt));
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }

  console.log("🤖 CLEAN AI DATA:", aiData);

  let planId: string;
  try {
    planId = await ctx.runMutation(api.plans.createPlan, {
      userId: user_id,
      name: `${goal} Plan - ${new Date().toLocaleDateString()}`,
      workoutPlan: aiData.workoutPlan,
      dietPlan: aiData.dietPlan,
      // proteinTarget: aiData.dietPlan.proteinTarget,
      isActive: true
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "DB Error", details: String(err) }) as any, {
      status: 500
    });
  }

  console.log("✅ SAVED PLAN:", planId);

  return new Response(JSON.stringify({ success: true, planId }), {
    status: 200
  });
});
