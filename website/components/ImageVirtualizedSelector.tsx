import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Input } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import clsx from "clsx";
import { FILE_RESOURCE_TYPE, TFile } from "common/file";
import Fuse from "fuse.js";
import { useMemo, useRef, useState } from "react";
import FileCard from "./public/file/FileCard";
import { UUID } from "common/global";

export function ImageVirtualizedSelector({
    resource_uuid,
    resource_type,
    onSelect,
    hideSearch,
}: {
    resource_uuid: UUID;
    resource_type: FILE_RESOURCE_TYPE;
    onSelect?: (file: TFile) => void;
    hideSearch?: boolean;
}) {
    const { data: images, isLoading } = useQuery<TFile[]>({
        queryKey: ["file", "by", "type", resource_type],
        refetchOnMount: true,
    });
    const [search, setSearch] = useState("");

    const fuse = useMemo(() => {
        return new Fuse(images || [], {
            keys: ["name", "resource_type"],
            // TODO: consider adding description/keywords
            threshold: 0.3,
        });
    }, [images]);

    const filteredImages = useMemo(() => {
        if (search) {
            return (
                fuse
                    .search(search)
                    .map((result) => result.item)
                    // Exclude images only uploaded to this resource,
                    // since they should be deleted in the upload modal
                    .filter(
                        (image) =>
                            !(
                                image.resource_uuid.length === 1 &&
                                image.resource_uuid.includes(resource_uuid)
                            ),
                    )
            );
        } else {
            return (
                images?.filter(
                    (image) =>
                        !(
                            image.resource_uuid.length === 1 &&
                            image.resource_uuid.includes(resource_uuid)
                        ),
                ) || []
            );
        }
    }, [images, fuse, search]);

    const scrollerRef = useRef<HTMLElement | null>(null);

    const COLUMNS = 3;
    const rows = Math.ceil((filteredImages?.length ?? 0) / COLUMNS);

    // Virtualized by row
    const imageVirtualizer = useVirtualizer({
        count: rows ?? 0,
        getScrollElement: () => scrollerRef.current,
        estimateSize: () => 150,
        overscan: 1,
        getItemKey: (index) => filteredImages?.[index * COLUMNS]?.uuid ?? index,
    });

    return (
        <div className={clsx("w-full flex flex-col gap-4")}>
            {!hideSearch && (
                <Input
                    isClearable
                    className="w-full sm:max-w-[64%] text-for"
                    variant="bordered"
                    placeholder="Search other resources..."
                    startContent={<MagnifyingGlassIcon className="size-6" />}
                    value={search}
                    onValueChange={setSearch}
                    onClear={() => setSearch("")}
                    isDisabled={isLoading}
                    classNames={{
                        input: "placeholder:text-foreground-100 text-medium",
                    }}
                />
            )}
            <main
                ref={scrollerRef}
                className="w-full max-h-[600px] overflow-auto relative"
            >
                <div
                    style={{
                        height: `${imageVirtualizer.getTotalSize()}px`,
                    }}
                    className="w-full relative min-h-52"
                >
                    {filteredImages && filteredImages.length > 0 ? (
                        imageVirtualizer
                            .getVirtualItems()
                            .map((virtualItem) => {
                                const rowImages = filteredImages.slice(
                                    virtualItem.index * COLUMNS,
                                    virtualItem.index * COLUMNS + COLUMNS,
                                );
                                return (
                                    <div
                                        key={virtualItem.key}
                                        data-index={virtualItem.index}
                                        ref={imageVirtualizer.measureElement}
                                        className="absolute top-0 left-0 w-full flex flex-row"
                                        style={{
                                            transform: `translateY(${virtualItem.start}px)`,
                                        }}
                                    >
                                        {rowImages.map((image) => {
                                            const isSelected =
                                                image.resource_uuid.includes(
                                                    resource_uuid,
                                                );
                                            return (
                                                <div className="min-w-0 w-1/3 p-1">
                                                    <FileCard
                                                        file={image}
                                                        resource_type={
                                                            image.resource_type
                                                        }
                                                        resource_uuid={
                                                            image.resource_uuid
                                                        }
                                                        nativeImg
                                                        onSelect={onSelect}
                                                        isSelected={isSelected}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })
                    ) : (
                        <div
                            className={clsx(
                                "size-full flex items-center justify-center",
                                "text-default-400",
                            )}
                        >
                            No images match this search.
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
