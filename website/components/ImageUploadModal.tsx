import {
    addToast,
    ModalContent,
    ModalBody,
    Button,
    Modal,
} from "@heroui/react";
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { TFile, FILE_RESOURCE_TYPE } from "common/file";
import FileCard from "./public/file/FileCard";
import axios from "axios";
import { UUID } from "common/global";
import clsx from "clsx";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import { ImageVirtualizedSelector } from "./ImageVirtualizedSelector";

async function deleteImage({
    resource_type,
    file_uuid,
    resource_uuid,
}: {
    resource_type: FILE_RESOURCE_TYPE;
    file_uuid: UUID;
    resource_uuid: UUID | UUID[];
}) {
    return (
        await axios.delete<TFile>(
            `/api/v3/file/by/${resource_type}/${file_uuid}/${resource_uuid}`,
        )
    ).data;
}

async function uploadNewImage({
    resource_uuid,
    resource_type,
    file,
}: {
    resource_uuid: UUID | UUID[];
    resource_type: FILE_RESOURCE_TYPE;
    file: File;
}) {
    const formData = new FormData();
    formData.append("file", file);
    return (
        await await axios.post(
            `/api/v3/file/for/${resource_type}/${resource_uuid}`,
            formData,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            },
        )
    ).data;
}

async function addImageToResource({
    resource_uuid,
    resource_type,
    file_uuid,
}: {
    resource_uuid: UUID | UUID[];
    resource_type: FILE_RESOURCE_TYPE;
    file_uuid: UUID;
}) {
    return (
        await await axios.patch<{ file: TFile; resource?: { uuid: UUID } }>(
            `/api/v3/file/${file_uuid}/add/${resource_type}`,
            {
                resource_uuids: resource_uuid,
            },
        )
    ).data;
}

export function ImageUploadModal({
    isOpen,
    onOpenChange,
    images: propImages,
    resource_type,
    resource_uuid,
}: {
    isOpen: boolean;
    onOpenChange: () => void;
    images?: TFile[];
    resource_type: FILE_RESOURCE_TYPE;
    resource_uuid: UUID | UUID[];
}) {
    const queryClient = useQueryClient();
    const normalizedUUID = Array.isArray(resource_uuid)
        ? resource_uuid[0]
        : resource_uuid;

    const { data: queryImages } = useQuery<TFile[]>({
        queryKey: ["file", "by", resource_type, normalizedUUID],
        refetchOnWindowFocus: false,
        enabled: !propImages,
    });

    const images = propImages || queryImages || [];

    const deleteMutation = useMutation({
        mutationFn: deleteImage,
        onSuccess: (data: TFile) => {
            // Re-pull this resource
            queryClient.invalidateQueries({
                queryKey: ["file", "by", resource_type, normalizedUUID],
            });
            // Update image selector
            queryClient.setQueryData(
                ["file", "by", "type", resource_type],
                (old: TFile[]) =>
                    old.map((old_file) =>
                        old_file.uuid === data.uuid ? data : old_file,
                    ),
            );
            addToast({
                title: `Successfully removed image`,
                color: "success",
            });
        },
    });

    const uploadMutation = useMutation({
        mutationFn: uploadNewImage,
        onSuccess: (data: TFile) => {
            queryClient.setQueryData(
                ["file", "by", resource_type, normalizedUUID],
                (old: TFile[]) => old.concat(data),
            );
            addToast({
                title: `Successfully uploaded image`,
                color: "success",
            });
        },
    });

    const addMutation = useMutation({
        mutationFn: addImageToResource,
        onSuccess: (data: { file: TFile; resource?: { uuid: UUID } }) => {
            console.log("Data", data.file, data.resource);
            queryClient.setQueryData(
                ["file", "by", resource_type, normalizedUUID],
                (old: TFile[]) => old.concat(data.file),
            );
            queryClient.setQueryData(
                ["file", "by", "type", resource_type],
                (old: TFile[]) =>
                    old.map((old_file) =>
                        old_file.uuid === data.file.uuid ? data.file : old_file,
                    ),
            );
            addToast({
                title: `Successfully added image`,
                color: "success",
            });
        },
    });

    // Upload files when finished
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        e.preventDefault();
        if (e.target.files) {
            uploadMutation.mutate({
                resource_uuid: resource_uuid,
                resource_type: resource_type,
                file: e.target.files[0],
            });
        }
    };

    const onUpload = () => document.getElementById("imageUpload")?.click();

    return (
        <Modal
            isOpen={isOpen}
            placement="bottom-center"
            onOpenChange={onOpenChange}
            className="flex flex-col justify-center overflow-auto py-3"
            size="5xl"
            scrollBehavior="inside"
            disableAnimation
        >
            <input
                type="file"
                id="imageUpload"
                className="hidden"
                onChange={handleFileChange}
            />
            <ModalContent className="flex flex-col justify-center">
                <ModalBody>
                    <div className={clsx("flex flex-row gap-2 size-full")}>
                        <div className="size-full min-h-fit flex flex-col gap-4">
                            <div className="flex gap-4 items-center justify-between">
                                <div className="font-bold text-xl">
                                    Add and Remove Images
                                </div>
                                <Button
                                    color="primary"
                                    variant="light"
                                    className={clsx(
                                        "border-2 border-primary-300",
                                    )}
                                    endContent={
                                        <ArrowUpTrayIcon className="size-6" />
                                    }
                                    onPress={onUpload}
                                />
                            </div>

                            <div className="grid grid-cols-2 min-h-fit gap-4 w-full">
                                {images.map((image) => {
                                    return (
                                        <FileCard
                                            key={image.uuid}
                                            file={image}
                                            resource_type={resource_type}
                                            resource_uuid={resource_uuid}
                                            deleteMutation={deleteMutation}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                        <div
                            className={clsx(
                                "min-w-0.5 min-h-full",
                                "rounded-full bg-default-300",
                            )}
                        />

                        <ImageVirtualizedSelector
                            resource_uuid={normalizedUUID}
                            resource_type={resource_type}
                            onSelect={(file) => {
                                if (
                                    file.resource_uuid.includes(normalizedUUID)
                                ) {
                                    deleteMutation.mutate({
                                        resource_type,
                                        resource_uuid: resource_uuid,
                                        file_uuid: file.uuid,
                                    });
                                } else {
                                    addMutation.mutate({
                                        resource_type,
                                        resource_uuid: resource_uuid,
                                        file_uuid: file.uuid,
                                    });
                                }
                            }}
                        />
                    </div>
                </ModalBody>
            </ModalContent>
        </Modal>
    );
}
