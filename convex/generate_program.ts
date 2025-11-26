import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

function wordsToNumber(text: string): number | null {
  console.log("🔍 wordsToNumber() input:", text);

  const digits = text.match(/(\d+(\.\d+)?)/);
  if (digits) {
    console.log("➡️ Found digits:", digits[1]);
    return Math.round(Number(digits[1]));
  }

  const map: Record<string, number> = {
    zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9,
    ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16,
    seventeen:17, eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50,
    sixty:60, seventy:70, eighty:80, ninety:90, hundred:100, thousand:1000
  };

  const tokens = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  console.log("➡️ Tokenized words:", tokens);

  let total = 0, current = 0;
  for (const t of tokens) {
    if (!isNaN(Number(t))) {
      current += Number(t);
    } else if (map[t] !== undefined) {
      const val = map[t];
      if (val === 100 || val === 1000) current = (current || 1) * val;
      else current += val;
    }
  }
  total += current;

  console.log("➡️ wordsToNumber() output:", total || null);
  return total || null;
}

function parseHeightToCm(raw: string | undefined | null): number | null {
  console.log("🔍 parseHeightToCm() input:", raw);

  if (!raw) return null;
  const s = raw.toLowerCase().trim();

  const cmMatch = s.match(/(\d+(?:\.\d+)?)\s*cm/);
  if (cmMatch) {
    const val = Math.round(Number(cmMatch[1]));
    console.log("➡️ Matched CM:", val);
    return val;
  }

  const ftInMatch = s.match(/(\d{1,2})\s*(?:ft|feet|foot|'|’)\s*(\d{1,2})?\s*(?:in|inches|")?/);
  if (ftInMatch) {
    const ft = Number(ftInMatch[1]);
    const inch = Number(ftInMatch[2] || 0);
    const cm = Math.round((ft * 12 + inch) * 2.54);
    console.log("➡️ Matched FT+IN:", cm);
    return cm;
  }

  const twoNums = s.match(/^\s*(\d{1,2})\s+(\d{1,2})\s*$/);
  if (twoNums) {
    const ft = Number(twoNums[1]);
    const inch = Number(twoNums[2]);
    const cm = Math.round((ft * 12 + inch) * 2.54);
    console.log("➡️ Matched '5 9':", cm);
    return cm;
  }

  const num = wordsToNumber(s);
  if (num !== null) {
    const cm = num <= 8 ? Math.round(num * 30.48) : Math.round(num);
    console.log("➡️ Word-number converted height:", cm);
    return cm;
  }

  console.log("❌ Height parsing failed:", raw);
  return null;
}

function parseWeightToKg(raw: string | undefined | null): number | null {
  console.log("🔍 parseWeightToKg() input:", raw);

  if (!raw) return null;
  const s = raw.toLowerCase().trim();

  const kgMatch = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilogram|kilograms|kilos)/);
  if (kgMatch) {
    const val = Math.round(Number(kgMatch[1]));
    console.log("➡️ Matched KG:", val);
    return val;
  }

  const lbMatch = s.match(/(\d+(?:\.\d+)?)\s*(lb|lbs|pound|pounds)/);
  if (lbMatch) {
    const val = Math.round(Number(lbMatch[1]) * 0.45359237);
    console.log("➡️ Matched LB → KG:", val);
    return val;
  }

  const digits = s.match(/(\d+(?:\.\d+)?)/);
  if (digits) {
    const n = Number(digits[1]);
    const val = n > 200 ? Math.round(n * 0.45359237) : Math.round(n);
    console.log("➡️ Matched digits:", val);
    return val;
  }

  const num = wordsToNumber(s);
  if (num !== null) {
    const val = num > 200 ? Math.round(num * 0.45359237) : Math.round(num);
    console.log("➡️ Word-number converted weight:", val);
    return val;
  }

  console.log("❌ Weight parsing failed:", raw);
  return null;
}

/* ---- Endpoint ---------------------------------------------------------- */
export const POST = httpAction(async (ctx, request) => {
  try {
    const rawBody = await request.text();

    console.log("\n================ NEW REQUEST ================");
    console.log("🔵 RAW BODY RECEIVED:", rawBody);

    let body: any;
    try {
      body = JSON.parse(rawBody || "{}");
      console.log("🟢 PARSED BODY:", body);
    } catch (e) {
      console.error("❌ Invalid JSON:", e);
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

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

    // console.log("🟡 RAW EXTRACTED FIELDS:", {
    //   full_name,
    //   user_id,
    //   rawAge,
    //   rawHeight,
    //   rawWeight,
    //   goal,
    //   rawWorkoutDays,
    //   fitness_level,
    //   allergies,
    //   diet_preference
    // });

    // 🚨 Add deep logs on parsing
    console.log("🔍 STARTING PARSING...");

    const age = rawAge ? (Number(String(rawAge)) || wordsToNumber(String(rawAge))) : null;
    const heightCm = rawHeight ? parseHeightToCm(String(rawHeight)) : null;
    const weightKg = rawWeight ? parseWeightToKg(String(rawWeight)) : null;
    const workout_days = rawWorkoutDays ? (Number(String(rawWorkoutDays)) || wordsToNumber(String(rawWorkoutDays))) : null;

    console.log("🟣 PARSED VALUES:", {
      age,
      heightCm,
      weightKg,
      workout_days
    });

    console.log("🔍 VALIDATING REQUIRED FIELDS...");

    const missing: string[] = [];
    if (!full_name) missing.push("full_name");
    if (!user_id) missing.push("user_id");
    if (!age) missing.push("age");
    if (!heightCm) missing.push("height");
    if (!weightKg) missing.push("weight");
    if (!goal) missing.push("goal");
    if (!workout_days) missing.push("workout_days");
    if (!fitness_level) missing.push("fitness_level");

    if (missing.length) {
      console.error("🔴 MISSING REQUIRED FIELDS:", missing);
      console.log("❌ FAIL RESPONSE SENT");
      return new Response(JSON.stringify({ error: "Missing required fields", missing }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const safeWorkoutDays = Math.max(1, Math.min(6, Number(workout_days)));
    const safeWeightKg = Number(weightKg);
    const safeHeightCm = Number(heightCm);

    // console.log("🟢 FINAL NORMALIZED VALUES:", {
    //   full_name,
    //   user_id,
    //   age,
    //   heightCm: safeHeightCm,
    //   weightKg: safeWeightKg,
    //   goal,
    //   workout_days: safeWorkoutDays,
    //   fitness_level,
    //   allergies,
    //   diet_preference
    // });

    const workoutPlan = {
      schedule: Array.from({ length: safeWorkoutDays }, (_, i) => `Day ${i + 1}`),
      exercises: Array.from({ length: safeWorkoutDays }, (_, i) => ({
        day: `Day ${i + 1}`,
        routines: [
          { name: "Compound Lift", sets: 4, reps: 8 },
          { name: "Accessory", sets: 3, reps: 12 }
        ]
      }))
    };

    const dietPlan = {
      dailyCalories: Math.max(1200, Math.round(24 * safeWeightKg)),
      meals: [
        { name: "Breakfast", foods: ["Oats", "Fruit", "Eggs"] },
        { name: "Lunch", foods: ["Rice/Chapati", "Protein", "Veg"] },
        { name: "Dinner", foods: ["Protein", "Veg", "Light Carb"] }
      ]
    };

    let planId;
    try {
      planId = await ctx.runMutation(api.plans.createPlan, {
        userId: user_id,
        name: `${goal} Plan - ${new Date().toLocaleDateString()}`,
        workoutPlan,
        dietPlan,
        isActive: true
      });

      console.log("🟢 PLAN SAVED WITH ID:", planId);
    } catch (err) {
      console.error("❌ DB ERROR:", err);
      return new Response(JSON.stringify({ error: "createPlan failed", details: String(err) }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    const programSummary = `Your plan is ready! You're aiming for ${goal} with ${safeWorkoutDays} workout days per week at a ${fitness_level} level. Check your profile to see the full plan.`;

    console.log("✅ SUCCESS RESPONSE SENT");
    return new Response(JSON.stringify({ programSummary, planId }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });

  } catch (err) {
    console.error("❌ UNEXPECTED ERROR:", err);
    return new Response(JSON.stringify({ error: "Unexpected error", details: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
});
