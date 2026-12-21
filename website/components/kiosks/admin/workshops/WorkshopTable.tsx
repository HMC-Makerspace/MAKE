import React from "react";
import {
    Selection,
    Button,
    useDisclosure,
    addToast,
    Spinner,
} from "@heroui/react";
import {
    PhotoIcon,
    UserIcon,
    PencilSquareIcon,
    CheckIcon,
    TrashIcon,
    PlusIcon,
    TagIcon,
    DocumentDuplicateIcon,
    RocketLaunchIcon,
    InboxStackIcon
} from "@heroicons/react/24/outline";
import { TWorkshop } from "common/workshop";
import { TCertification } from "common/certification";
import { TUser, TUserRole } from "common/user";
import MAKETable from "../../../Table.tsx";
import { UserChip } from "../../../user/UserChip.tsx";

import {
    convertTimestampToDate,
    zonedDateTimeToTimestamp,
} from "../../../../utils.tsx";
import WorkshopPeopleModal from "./WorkshopPeopleModal.tsx";
import WorkshopEditModal from "./WorkshopEditModal.tsx";
import RequiredCertsModal from "../certifications/RequiredCertsModal.tsx";
import { UUID } from "common/global.ts";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { now } from "@internationalized/date";
import { useConfig } from "../../../../queries/useConfig.tsx";
import { RequiredRolesModal } from "../../../RequiredRoles.tsx";
import DeleteModal from "../../../DeleteModal";
import { FILE_RESOURCE_TYPE } from "../../../../../common/file.ts";
import { ImageUploadModal } from "../../../ImageUploadModal.tsx";

// TODO-
// [] FIX TIME
// [] FIX AUTHORIZED ROLES

const columns = [
    { name: "Title", id: "title" },
    { name: "Description", id: "description" },
    { name: "Instructors + Support", id: "instructors" },
    { name: "Time", id: "ws_time" },
    { name: "Live", id: "timestamp_public" },
    { name: "Capacity", id: "capacity" },
    { name: "Certifications", id: "required_certifications" },
    // {name: 'RSVP List', id:'rsvp_list'},
    // {name: 'Sign-In List', id:'sign_in_list'},
    { name: "People", id: "signups" },
    { name: "Photos", id: "photos" },
    { name: "Accessor Roles", id: "available_to" },
    { name: "Viewer Roles", id: "visible_to" },
    { name: "Edit", id: "edit" },
    { name: "Duplicate", id: "duplicate" },
    { name: "Delete", id: "delete" },
];
const defaultColumns = [
    "title",
    "description",
    "instructors",
    "ws_time",
    "timestamp_public",
    "capacity",
    "signups",
    "required_certifications",
    // 'rsvp_list',
    // 'sign_in_list',
    "photos",
    "available_to",
    "visible_to",
    "edit",
    "duplicate",
    "delete",
];

async function patchWorkshop({
    uuid,
    patch,
}: {
    uuid: UUID;
    patch: Partial<TWorkshop>;
}) {
    return (
        await axios.patch<TWorkshop>(`/api/v3/workshop/${uuid}`, {
            partial_workshop_obj: patch,
        })
    ).data;
}

const deleteWorkshop = async ({ workshop_uuid }: { workshop_uuid: string }) => {
    return (await axios.delete(`/api/v3/workshop/${workshop_uuid}`)).data;
};

const duplicateWorkshop = async ({ workshop }: { workshop: TWorkshop }) => {
    const new_workshop: TWorkshop = {
        uuid: crypto.randomUUID(),
        title: workshop.title,
        description: workshop.description,
        instructors: workshop.instructors,
        support_instructors: workshop.support_instructors,
        capacity: workshop.capacity,
        timestamp_start: workshop.timestamp_start,
        timestamp_end: workshop.timestamp_end,
        timestamp_public: undefined,
        required_certifications: workshop.required_certifications,
        rsvp_list: [],
        reminder_emails_sent: [],
        sign_in_list: [],
        images: [], // Exclude images in duplication
        available_to: workshop.available_to,
        visible_to: workshop.visible_to,
    };

    return (
        await axios.post<TWorkshop>("/api/v3/workshop/", {
            workshop_obj: new_workshop,
        })
    ).data;
};

export default function WorkshopTable({
    workshops,
    users,
    certs,
    roles,

    isLoading,
}: {
    workshops: TWorkshop[];
    users: TUser[];
    certs: TCertification[];
    roles: TUserRole[];

    isLoading: boolean;
}) {
    const config = useConfig();
    const queryClient = useQueryClient();
    const patchMutation = useMutation({
        mutationFn: patchWorkshop,
        onSuccess: (data) => {
            queryClient.setQueryData(["workshop", data.uuid], data);
            queryClient.setQueryData(["workshop"], (old: TWorkshop[]) =>
                old.map((w) => (w.uuid === data.uuid ? data : w)),
            );
            addToast({
                title: `Successfully updated workshop`,
                color: "success",
            });
        },
        onError: (e) => {
            addToast({
                title: `Error: ${e.message}`,
                color: "danger",
            });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: deleteWorkshop,
        onSuccess: (data, variables) => {
            queryClient.setQueryData(["workshop"], (old: TWorkshop[]) =>
                old.filter((w) => w.uuid !== variables.workshop_uuid),
            );
            addToast({
                title: "Successfully deleted workshop",
                color: "success",
            });
        },
        onError: (e) => {
            addToast({
                title: `Deletion error: ${e}`,
                color: "danger",
            });
        },
    });
    const duplicateMutation = useMutation({
        mutationFn: duplicateWorkshop,
        onSuccess: (data, variables) => {
            queryClient.setQueryData(["workshop", data.uuid], data);
            queryClient.setQueryData(["workshop"], (old: TWorkshop[]) => [
                data,
                ...old,
            ]);
            addToast({
                title: "Successfully duplicated workshop",
                color: "success",
            });
        },
        onError: (e) => {
            addToast({
                title: `Duplication error: ${e}`,
                color: "danger",
            });
        },
    });

    const [visibleColumns, setVisibleColumns] = React.useState<Selection>(
        new Set(defaultColumns),
    );

    const [selectedWorkshop, setSelectedWorkshop] = React.useState<
        TWorkshop | undefined
    >(undefined);
    const [isNew, setIsNew] = React.useState<boolean>(false);
    const [isBatch, setIsBatch] = React.useState<boolean>(false);
    const {
        isOpen: deleteIsOpen,
        onOpen: deleteOnOpen,
        onClose: deleteOnClose,
        onOpenChange: deleteOnOpenChange,
    } = useDisclosure();

    const {
        isOpen: peopleIsOpen,
        onOpen: peopleOnOpen,
        onOpenChange: peopleOnOpenChange,
    } = useDisclosure();
    const {
        isOpen: imagesIsOpen,
        onOpen: imagesOnOpen,
        onOpenChange: imagesOnOpenChange,
    } = useDisclosure();
    const {
        isOpen: editIsOpen,
        onOpen: editOnOpen,
        onOpenChange: editOnOpenChange,
    } = useDisclosure();
    const {
        isOpen: certsIsOpen,
        onOpen: certsOnOpen,
        onOpenChange: certsOnOpenChange,
    } = useDisclosure();
    const {
        isOpen: acrolesIsOpen,
        onOpen: acrolesOnOpen,
        onOpenChange: acrolesOnOpenChange,
    } = useDisclosure();
    const {
        isOpen: vwrolesIsOpen,
        onOpen: vwrolesOnOpen,
        onOpenChange: vwrolesOnOpenChange,
    } = useDisclosure();

    return (
        <div className="flex flex-col max-h-full overflow-auto">
            <div className="flex flex-col justify-center items-center relative">
                <h1 className="text-xl font-bold text-foreground-900 mb-2">
                    Workshops
                </h1>
                <h3 className="text-l text-foreground-900 mb-4">
                    View, edit, and create workshops.
                </h3>
                <div className="relative lg:absolute top-0 right-0 mb-4 flex gap-2">
                    <Button
                        color="primary"
                        isDisabled={isLoading}
                        startContent={<PlusIcon className="size-6" />}
                        onPress={() => {
                            let t = zonedDateTimeToTimestamp(
                                now(config.schedule.timezone),
                            );
                            setIsNew(true);
                            setSelectedWorkshop({
                                uuid: crypto.randomUUID(),
                                title: "",
                                instructors: [],
                                timestamp_public: t - (t % 60),
                                timestamp_start: t - (t % 60),
                                timestamp_end: t - (t % 60) + 60 * 60 * 24,
                                rsvp_list: [],
                                reminder_emails_sent: [],
                                sign_in_list: [],
                                available_to: null, // RSVP-able by everyone
                                visible_to: null, // visible to everyone
                            });
                            setIsBatch(false);
                            editOnOpen();
                        }}
                    >
                        Create
                    </Button>

                    <Button
                        color="primary"
                        isDisabled={isLoading}
                        startContent={<InboxStackIcon className="size-6" />}
                        onPress={() => {
                            let t = zonedDateTimeToTimestamp(
                                now(config.schedule.timezone),
                            );
                            setIsNew(true);
                            setSelectedWorkshop({
                                uuid: crypto.randomUUID(),
                                title: "",
                                instructors: [],
                                timestamp_public: t - (t % 60),
                                timestamp_start: t - (t % 60),
                                timestamp_end: t - (t % 60) + 60 * 60 * 24,
                                rsvp_list: [],
                                reminder_emails_sent: [],
                                sign_in_list: [],
                                available_to: null, // RSVP-able by everyone
                                visible_to: null, // visible to everyone
                            });
                            setIsBatch(true);
                            editOnOpen();
                        }}
                    >
                        Batch Create
                    </Button>
                </div>
            </div>
            {workshops.length > 0 ? (
                <MAKETable
                    content={workshops}
                    columns={columns}
                    visibleColumns={visibleColumns}
                    multiSelect={false}
                    isLoading={isLoading}
                    loadingContent={(ref) => (
                        <div className="flex w-full justify-center">
                            <Spinner color="white" ref={ref} />
                        </div>
                    )}
                    customColumnComponents={{
                        title: (workshop) => {
                            return (
                                <div>
                                    <h2 className="font-bold text-color[#403c38]">
                                        {workshop.title}
                                    </h2>
                                </div>
                            );
                        },
                        description: (workshop) => {
                            return (
                                <div className="min-w-[15vw]">
                                    {workshop.description}
                                </div>
                            );
                        },
                        instructors: (workshop) => {
                            return (
                                <div className="flex flex-col gap-2 my-2">
                                    {workshop.instructors.map((instructor) => (
                                        <UserChip
                                            key={instructor}
                                            size="sm"
                                            user_uuid={instructor}
                                            user={users.find(
                                                (u) => u.uuid === instructor,
                                            )}
                                            roles={roles}
                                            certs={certs}
                                            color="secondary"
                                        />
                                    ))}
                                    {workshop.support_instructors && (
                                        <>
                                            {workshop.support_instructors.map(
                                                (instructor) => (
                                                    <UserChip
                                                        key={instructor}
                                                        size="sm"
                                                        user_uuid={instructor}
                                                        user={users.find(
                                                            (u) =>
                                                                u.uuid ===
                                                                instructor,
                                                        )}
                                                        roles={roles}
                                                        certs={certs}
                                                    />
                                                ),
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        },
                        ws_time: (workshop) => {
                            return (
                                <div className="flex flex-col min-w-[6vw]">
                                    <h2 className=" text-center">
                                        {new Date(
                                            workshop.timestamp_start * 1000,
                                        ).toLocaleDateString()}
                                        ,
                                    </h2>
                                    <h2 className="text-sm">
                                        {new Date(
                                            workshop.timestamp_start * 1000,
                                        ).toLocaleTimeString()}{" "}
                                        -{" "}
                                        {new Date(
                                            workshop.timestamp_end * 1000,
                                        ).toLocaleTimeString()}
                                    </h2>
                                </div>
                            );
                        },
                        timestamp_public: (workshop) => {
                            return (
                                <>
                                    {workshop.timestamp_public &&
                                    workshop.timestamp_public >
                                        Date.now() / 1000 ? (
                                        <div className="min-w-[6vw]">
                                            <h2 className="text-center">
                                                {convertTimestampToDate(
                                                    workshop.timestamp_public,
                                                )}
                                            </h2>
                                        </div>
                                    ) : (
                                        <div className="flex justify-center">
                                            <Button
                                                isIconOnly
                                                color="success"
                                                radius="full"
                                                startContent={
                                                    <CheckIcon className="size-6" />
                                                }
                                            />
                                        </div>
                                    )}
                                </>
                            );
                        },
                        capacity: (workshop) => {
                            return (
                                <div className="text-center">
                                    {workshop.capacity ? (
                                        <p>{workshop.capacity}</p>
                                    ) : (
                                        <p>No Max Capacity</p>
                                    )}
                                </div>
                            );
                        },
                        required_certifications: (workshop) => (
                            <div className="flex w-full justify-center">
                                <Button
                                    isIconOnly
                                    className="bg-default-300 mx-auto"
                                    startContent={
                                        <TagIcon className="size-6" />
                                    }
                                    onPress={() => {
                                        setSelectedWorkshop(workshop);
                                        certsOnOpen();
                                    }}
                                />
                            </div>
                        ),
                        signups: (workshop) => (
                            <Button
                                isIconOnly
                                className="bg-default-300"
                                startContent={<UserIcon className="size-6" />}
                                onPress={() => {
                                    setSelectedWorkshop(workshop);
                                    peopleOnOpen();
                                }}
                            />
                        ),
                        photos: (workshop) => (
                            <Button
                                isIconOnly
                                className="bg-default-300"
                                startContent={<PhotoIcon className="size-6" />}
                                onPress={() => {
                                    setSelectedWorkshop(workshop);
                                    imagesOnOpen();
                                }}
                            />
                        ),
                        available_to: (workshop) => (
                            <div className="flex w-full justify-center">
                                <Button
                                    isIconOnly
                                    className="bg-default-300 mx-auto"
                                    startContent={
                                        <RocketLaunchIcon className="size-6" />
                                    }
                                    onPress={() => {
                                        setSelectedWorkshop(workshop);
                                        acrolesOnOpen();
                                    }}
                                />
                            </div>
                        ),
                        visible_to: (workshop) => (
                            <div className="flex w-full justify-center">
                                <Button
                                    isIconOnly
                                    className="bg-default-300 mx-auto"
                                    startContent={
                                        <RocketLaunchIcon className="size-6" />
                                    }
                                    onPress={() => {
                                        setSelectedWorkshop(workshop);
                                        vwrolesOnOpen();
                                    }}
                                />
                            </div>
                        ),
                        edit: (workshop) => {
                            return (
                                <>
                                    <Button
                                        isIconOnly
                                        color="primary"
                                        startContent={
                                            <PencilSquareIcon className="size-6" />
                                        }
                                        onPress={() => {
                                            setSelectedWorkshop(workshop);
                                            setIsNew(false);
                                            setIsBatch(false);
                                            editOnOpen();
                                        }}
                                    ></Button>
                                </>
                            );
                        },
                        duplicate: (workshop) => {
                            return (
                                <>
                                    <Button
                                        isIconOnly
                                        color="primary"
                                        startContent={
                                            <DocumentDuplicateIcon className="size-6" />
                                        }
                                        onPress={() => {
                                            duplicateMutation.mutate({
                                                workshop: workshop,
                                            });
                                        }}
                                    ></Button>
                                </>
                            );
                        },
                        delete: (workshop) => {
                            return (
                                <>
                                    <Button
                                        isIconOnly
                                        color="danger"
                                        startContent={
                                            <TrashIcon className="size-6" />
                                        }
                                        onPress={() => {
                                            setSelectedWorkshop(workshop);
                                            deleteOnOpen();
                                        }}
                                    ></Button>
                                </>
                            );
                        },
                    }}
                />
            ) : (
                <p>No Workshops Found</p>
            )}
            {selectedWorkshop && (
                <>
                    <DeleteModal
                        itemType="workshop"
                        itemName={selectedWorkshop.title}
                        onSubmit={() => {
                            deleteMutation.mutate({
                                workshop_uuid: selectedWorkshop.uuid,
                            });
                            deleteOnClose();
                        }}
                        isOpen={deleteIsOpen}
                        onOpenChange={deleteOnOpenChange}
                        isLoading={deleteMutation.isPending}
                    />
                    <WorkshopPeopleModal
                        key={`${selectedWorkshop.uuid}-people`}
                        workshop={selectedWorkshop}
                        isOpen={peopleIsOpen}
                        onOpenChange={peopleOnOpenChange}
                    />
                    <ImageUploadModal
                        isOpen={imagesIsOpen}
                        onOpenChange={imagesOnOpenChange}
                        resource_type={FILE_RESOURCE_TYPE.WORKSHOP}
                        resource_uuid={selectedWorkshop.uuid}
                    />
                    <WorkshopEditModal
                        key={`${selectedWorkshop.uuid}-edit`}
                        workshop={selectedWorkshop}
                        users={users}
                        certs={certs}
                        roles={roles}
                        isNew={isNew}
                        isOpen={editIsOpen}
                        onOpenChange={editOnOpenChange}
                        batchEdit={isBatch}
                    />
                    <RequiredCertsModal
                        mode="single"
                        key={selectedWorkshop.uuid}
                        element={selectedWorkshop}
                        parentKitCerts={undefined}
                        certifications={certs}
                        isOpen={certsIsOpen}
                        onOpenChange={certsOnOpenChange}
                        patchMutation={patchMutation}
                    />
                    <RequiredRolesModal
                        type="available_to"
                        key={`${selectedWorkshop.uuid}-acroles`}
                        element={selectedWorkshop}
                        roles={roles}
                        isOpen={acrolesIsOpen}
                        onOpenChange={acrolesOnOpenChange}
                        patchMutation={patchMutation}
                    />
                    <RequiredRolesModal
                        type="visible_to"
                        key={`${selectedWorkshop.uuid}-vwroles`}
                        element={selectedWorkshop}
                        roles={roles}
                        isOpen={vwrolesIsOpen}
                        onOpenChange={vwrolesOnOpenChange}
                        patchMutation={patchMutation}
                    />
                </>
            )}
        </div>
    );
}
