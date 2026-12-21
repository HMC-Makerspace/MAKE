import {
    DocumentTextIcon,
    CubeTransparentIcon,
    DocumentChartBarIcon,
    ArchiveBoxIcon,
    PhotoIcon,
    FilmIcon,
    MusicalNoteIcon,
    IdentificationIcon,
    DocumentIcon,
    TrashIcon,
    ClockIcon,
} from "@heroicons/react/24/solid";
import {
    Card,
    CardFooter,
    Button,
    Image,
    Tooltip,
    Skeleton,
} from "@heroui/react";
import { UseMutationResult } from "@tanstack/react-query";
import clsx from "clsx";
import { FILE_RESOURCE_TYPE, FileUUID, TFile } from "../../../../common/file";
import { UUID } from "../../../../common/global.ts";
import { relativeTimestampToString } from "../../../utils";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { motion } from "motion/react";
import { useState } from "react";

// Get icon per extension, or a default icon.
function iconForExtension(extension: string) {
    switch (extension.toLowerCase()) {
        case "docx":
        case "doc":
        case "pdf":
        case "txt":
            return <DocumentTextIcon key={extension} className="size-24" />;
        case "stl":
        case "3mf":
        case "obj":
        case "step":
        case "stp":
        case "f3d":
            return <CubeTransparentIcon key={extension} className="size-24" />;
        case "xlsx":
        case "xls":
        case "csv":
        case "tsv":
            return <DocumentChartBarIcon key={extension} className="size-24" />;
        case "zip":
        case "gz":
        case "7z":
        case "dmg":
        case "pkg":
            return <ArchiveBoxIcon key={extension} className="size-24" />;
        case "dng":
        case "heic":
        case "raw":
        case "heif":
            return <PhotoIcon key={extension} className="size-24" />;
        case "mov":
        case "mp4":
        case "avi":
        case "mkv":
            return <FilmIcon key={extension} className="size-24" />;
        case "mp3":
        case "wav":
        case "flac":
        case "aac":
            return <MusicalNoteIcon key={extension} className="size-24" />;
        case "apng":
        case "png":
        case "avif":
        case "gif":
        case "jpg":
        case "jpeg":
        case "jfif":
        case "pjpeg":
        case "pjp":
        case "jxl":
        case "svg":
        case "webp":
        case "bmp":
        case "tif":
        case "tiff":
            return null; // No icon shown for images
    }
    return <DocumentIcon key={extension} className="size-24" />;
}

export default function FileCard({
    file,
    resource_type,
    resource_uuid,
    nativeImg,
    onSelect,
    isSelected,
    deleteMutation,
    disableDeletion = false,
    showFooter = false,
}: {
    file: TFile;
    resource_type: FILE_RESOURCE_TYPE;
    resource_uuid: UUID | UUID[];
    nativeImg?: boolean;
    onSelect?: (file: TFile) => void;
    isSelected?: boolean;
    deleteMutation?: UseMutationResult<
        {},
        Error,
        {
            file_uuid: FileUUID;
            resource_type: FILE_RESOURCE_TYPE;
            resource_uuid: UUID | UUID[];
        }
    >;
    disableDeletion?: boolean;
    showFooter?: boolean;
}) {
    const extension = file.name.split(".").at(-1)?.toLowerCase();
    const icon = iconForExtension(extension || "");
    const [skeleton, showSkeleton] = useState(true);
    return (
        <div className="relative">
            <Card
                id={`Card-${file.uuid}`}
                key={file.uuid}
                isFooterBlurred
                as={onSelect ? motion.div : undefined}
                className={clsx(
                    "border-none aspect-square relative",
                    onSelect && "cursor-pointer",
                )}
                radius="lg"
                onTap={onSelect ? () => onSelect(file) : undefined}
                whileTap={{
                    scale: 0.97,
                    transition: {
                        ease: "easeOut",
                        duration: 0.01,
                    },
                }}
            >
                {!icon ? (
                    nativeImg ? (
                        <div className={isSelected ? "opacity-disabled" : ""}>
                            {skeleton && (
                                <Skeleton className="absolute size-full flex" />
                            )}
                            <img
                                alt={file.name}
                                src={`/api/v3/file/download/${file.uuid}`}
                                className={clsx(
                                    "absolute object-cover size-full",
                                )}
                                loading="lazy"
                                onLoad={() => showSkeleton(false)}
                            />
                        </div>
                    ) : (
                        <Image
                            alt={file.name}
                            className={clsx(
                                "object-cover h-full",
                                isSelected && "opacity-disabled",
                            )}
                            classNames={{
                                wrapper:
                                    "absolute size-full aspect-square flex justify-center",
                            }}
                            src={`/api/v3/file/download/${file.uuid}`}
                            isBlurred
                        />
                    )
                ) : (
                    <div
                        className={clsx(
                            "flex items-center size-full",
                            "justify-center transition-colors-opacity",
                            showFooter && "pb-8",
                        )}
                    >
                        {icon}
                    </div>
                )}
            </Card>

            {isSelected && (
                <div className="absolute top-2 right-2">
                    <CheckCircleIcon
                        className={clsx("size-5 text-success-300")}
                        fill="hsl(var(--heroui-success-300) / 0.4)"
                    />
                </div>
            )}

            {showFooter && (
                <CardFooter
                    className={clsx(
                        "justify-between bg-default-300/40",
                        "border-1 py-1 border-white/20",
                        "absolute before:rounded-xl",
                        "rounded-large bottom-1",
                        "w-[calc(100%_-_8px)]",
                        "shadow-small ml-1 z-10",
                    )}
                >
                    <p
                        className={clsx(
                            "text-tiny text-white/80",
                            "text-ellipsis overflow-hidden",
                            "hover:z-50 hover:overflow-visible",
                            "hover:bg-white/20 fixed max-w-[calc(100%_-_104px)]",
                            "hover:max-w-fit p-1 rounded-md transition-colors-opacity",
                        )}
                    >
                        {file.name}
                    </p>
                    <a
                        href={`/api/v3/file/download/${file.uuid}`}
                        download={file.name}
                    >
                        <Button
                            className="text-tiny text-white bg-black/20 hover:bg-black/30"
                            color="default"
                            radius="lg"
                            size="sm"
                            variant="flat"
                        >
                            Download
                        </Button>
                    </a>
                </CardFooter>
            )}
            {deleteMutation && (
                <Button
                    isIconOnly
                    size="sm"
                    variant="flat"
                    color="danger"
                    className="absolute top-2 right-2 z-20 text-white"
                    onPress={() =>
                        deleteMutation.mutate({
                            file_uuid: file.uuid,
                            resource_type: resource_type,
                            resource_uuid: resource_uuid,
                        })
                    }
                    isDisabled={disableDeletion || deleteMutation.isPending}
                >
                    <TrashIcon className="size-5" />
                </Button>
            )}
            {file.timestamp_expires && (
                <Tooltip
                    content={`Expires in ${
                        relativeTimestampToString(
                            file.timestamp_expires - Date.now() / 1000,
                        ).split(", ")[0]
                    }`}
                    color={
                        file.timestamp_expires - Date.now() / 1000 <
                        60 * 60 * 24 * 1 // Show a highlight if expiring in < 1 day
                            ? "danger"
                            : "default"
                    }
                >
                    <Button
                        isIconOnly
                        size="sm"
                        variant="flat"
                        // Show a warning if less than 2 days remaining
                        color={
                            file.timestamp_expires - Date.now() / 1000 <
                            60 * 60 * 24 * 1 // Show a highlight if expiring in < 1 day
                                ? "danger"
                                : "default"
                        }
                        className="absolute top-2 left-2 z-20"
                    >
                        <ClockIcon className="size-5" />
                    </Button>
                </Tooltip>
            )}
        </div>
    );
}
