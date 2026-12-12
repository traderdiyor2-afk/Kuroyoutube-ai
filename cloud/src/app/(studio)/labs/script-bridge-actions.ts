"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action";
import { requireOperator } from "@/lib/auth";
import { generateProjectScript } from "@/services/pipeline";

const ProjectId = z.string().regex(/^[a-z0-9]{20,40}$/);
export async function generateScriptLabScenesAction(
  projectId: string,
): Promise<ActionResult<{ title: string | null; scenes: number; status: string }>> {
  await requireOperator();
  const validatedProjectId = ProjectId.parse(projectId);
  const result = await toActionResult(async () => {
    const project = await generateProjectScript(validatedProjectId);
    return {
      title: project.title,
      scenes: project.scenes.length,
      status: project.status,
    };
  });
  revalidatePath(`/projects/${validatedProjectId}`);
  revalidatePath("/script-lab");
  return result;
}
