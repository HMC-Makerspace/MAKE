import { useCallback, useEffect, useState } from "react";
import { FILE_RESOURCE_TYPE, TFile } from "../../common/file.ts";
import { useQuery } from "@tanstack/react-query";
import { UUID } from "../../common/global.ts";
import { Button, useDisclosure, Image } from "@heroui/react";
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    CameraIcon,
    PlusIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { ImageUploadModal } from "./ImageUploadModal.tsx";

export default function ImageCarousel({
    resource_uuid,
    resource_type,
    editable = false,
    className = "",
    firstTime = false,
}: {
    resource_uuid: UUID | UUID[];
    resource_type: FILE_RESOURCE_TYPE;
    editable?: boolean;
    className?: string;
    firstTime?: boolean;
}) {
    const normalizedUUID = Array.isArray(resource_uuid)
        ? resource_uuid[0]
        : resource_uuid;

    const {
        data: images,
        isLoading,
        isFetching,
    } = useQuery<TFile[]>({
        queryKey: ["file", "by", resource_type, normalizedUUID],
        refetchOnWindowFocus: false,
        placeholderData: [],
    });

    const [index, setIndex] = useState<number>(0);

    // If the files change externally, we need to reset the index
    useEffect(() => {
        setIndex(0);
    }, [setIndex, isFetching]);

    //going to next slide functionality
    const nextImage = useCallback(() => {
        if (!images) return;
        setIndex((index + 1) % images.length);
    }, [index, setIndex, images?.length]);
    const prevImage = useCallback(() => {
        if (!images) return;
        setIndex(index - 1 < 0 ? images.length - 1 : index - 1);
    }, [index, setIndex, images?.length]);

    // Manage modal state
    const { isOpen: editIsOpen, onOpenChange: editOnOpenChange } =
        useDisclosure();

    if (!images || isLoading) {
        return <div></div>;
    }

    return (
        <div
            className={clsx(
                "relative h-full min-h-[150px] min-w-[150px] w-full content-center",
                className,
            )}
        >
            {images.length > 1 && (
                <Button
                    className=" absolute left-1 top-0 bottom-0 my-auto z-20"
                    variant="flat"
                    size="sm"
                    isIconOnly
                    radius="md"
                    onPress={prevImage}
                >
                    <ChevronLeftIcon className="size-6" />
                </Button>
            )}
            {images.length > 0 ? (
                <Image
                    src={
                        images[index]
                            ? `/api/v3/file/download/${images[index].uuid}`
                            : undefined
                    }
                    radius="md"
                    className="h-full w-full"
                    classNames={{
                        img: "h-full object-cover w-min justify-self-center",
                        wrapper: "h-full w-full !max-w-none",
                        blurredImg:
                            "translate-y-0 w-full min-w-full scale-100 rounded-3xl",
                    }}
                    isBlurred
                />
            ) : (
                !firstTime && (
                    <p className="text-center text-l text-bold">
                        No Images Found
                    </p>
                )
            )}

            {editable &&
                (firstTime && images.length === 0 ? (
                    <Button
                        isIconOnly
                        className="min-w-full h-full text-lg"
                        variant="bordered"
                        color="primary"
                        onPress={editOnOpenChange}
                        endContent={<PlusIcon className="size-7 ml-2" />}
                    >
                        Add Images
                    </Button>
                ) : (
                    <Button
                        isIconOnly
                        className="absolute bottom-2 right-2 z-30"
                        onPress={editOnOpenChange}
                    >
                        <CameraIcon className="size-7" />
                    </Button>
                ))}
            {images.length > 1 && (
                <Button
                    className="absolute right-1 top-0 bottom-0 my-auto z-20"
                    variant="flat"
                    size="sm"
                    isIconOnly
                    radius="md"
                    onPress={nextImage}
                >
                    <ChevronRightIcon className="size-6" />
                </Button>
            )}

            <ImageUploadModal
                isOpen={editIsOpen}
                onOpenChange={editOnOpenChange}
                images={images}
                resource_type={resource_type}
                resource_uuid={resource_uuid}
            />
        </div>
    );
}
