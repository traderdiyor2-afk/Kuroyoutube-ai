"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action";
import { requireOperator } from "@/lib/auth";
import { Id } from "@/lib/ids";
import { generateProjectScript } from "@/services/pipeline";

export async function generateScriptLabScenesAction(
  projectId: string,
): Promise<ActionResult<{ title: string | null; scenes: number; status: string }>> {
  await requireOperator();
  const result = await toActionResult(async () => {
    const project = await generateProjectScript(z.string().min(1).max(64).parse(projectId));
    return {
      title: project.title,
      scenes: project.scenes.length,
      status: project.status,
    };
  });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/script-lab");
  return result;
}
