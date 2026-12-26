import { NextRequest, NextResponse } from "next/server";
import { utapi } from "@/app/server/uploadthing";
import { isAdminRequest, mayDeleteFiles } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  try {
    // Only signed-in admins may delete files
    if (!(await isAdminRequest(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fileKeys } = await request.json();

    if (
      !fileKeys ||
      !Array.isArray(fileKeys) ||
      fileKeys.length === 0 ||
      fileKeys.length > 50 ||
      !fileKeys.every((k) => typeof k === "string" && k.length > 0)
    ) {
      return NextResponse.json(
        { error: "File keys are required" },
        { status: 400 }
      );
    }

    if (!(await mayDeleteFiles(request, fileKeys))) {
      return NextResponse.json({ error: "These photos belong to an event you can't change" }, { status: 403 });
    }

    // Delete files from UploadThing
    const result = await utapi.deleteFiles(fileKeys);

    return NextResponse.json({ success: true, result });
  } catch (error) {
    console.error("Error deleting files from UploadThing:", error);
    return NextResponse.json(
      { error: "Failed to delete files" },
      { status: 500 }
    );
  }
}

