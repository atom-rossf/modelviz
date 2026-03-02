// src/app/api/summarize/route.ts

import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY ?? "",
});

const SYSTEM_PROMPT = `You are a data architecture analyst. You will receive metadata about a Power BI / Microsoft Fabric Semantic Model (parsed from TMDL definition files).

Produce a concise, professional summary (3-5 paragraphs) covering:
1. Model architecture: schema pattern (star, snowflake, flat), fact vs dimension tables, and how they relate.
2. Data source mode and connectivity (Import, DirectQuery, Direct Lake, Composite).
3. Key measures and analytical capabilities (summarize the types of measures, not every individual one).
4. Row-Level Security (RLS) configuration if present.
5. Any notable patterns, potential concerns, or architectural observations.

Write in a professional, technical tone suitable for a data architect or BI engineer audience. Do not use markdown headers — write flowing paragraphs. Be specific about table names and relationships where relevant.`;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { modelMetadata } = body;

    if (!modelMetadata) {
      return NextResponse.json(
        { error: "Missing modelMetadata in request body" },
        { status: 400 }
      );
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "OpenAI API key not configured" },
        { status: 500 }
      );
    }

    const completion = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Analyze this semantic model:\n\n${JSON.stringify(modelMetadata, null, 2)}`,
        },
      ],
      temperature: 0.3,
      max_tokens: 1500,
    });

    const summary = completion.choices[0]?.message?.content ?? "";

    return NextResponse.json({ summary });
  } catch (err) {
    console.error("OpenAI API error:", err);
    const message =
      err instanceof Error ? err.message : "Unknown error calling OpenAI API";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
