import {
    Input,
    Selection,
    Button,
    DropdownTrigger,
    Dropdown,
    DropdownMenu,
    DropdownItem,
    Spinner,
    addToast,
    useDisclosure,
    ButtonGroup,
} from "@heroui/react";
import {
    MagnifyingGlassIcon as SearchIcon,
    ChevronDownIcon,
    PlusIcon,
    PencilSquareIcon,
    BookmarkIcon,
    TrashIcon,
} from "@heroicons/react/24/outline";

import React from "react";

import MAKETable from "../../../Table";

import { CertificationUUID, TCertification } from "common/certification";
import { CERTIFICATION_VISIBILITY } from "../../../../../common/certification";

import CertificationTag from "./CertificationTag";
import EditCertModal from "./EditCertModal";
import EditDocsModal from "../../../EditDocs";
import DeleteCertModal from "./DelCertModal";

import { UserRoleChip } from "../../../user/UserRoleChip";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import RequiredCertsModal from "./RequiredCertsModal";
import { relativeTimestampToString } from "../../../../utils";
import { TUserRole } from "common/user";
import { UserRoleList } from "../../../user/UserRoleList";
import Fuse from "fuse.js";
import { ColumnSelect } from "../../../Table";

const baseColumns = [
    { name: "UUID", id: "uuid" },
    { name: "Name", id: "name" },
    { name: "Description", id: "description" },
    { name: "Max Level", id: "max_level" },
    { name: "Expires After", id: "seconds_valid_for" },
    { name: "Viewer Roles", id: "visible_to" },
    { name: "Documents", id: "documents" },
    { name: "Prerequisites", id: "prerequisites" },
    { name: "Delete", id: "delete" },
];

const updateCertDocs = async ({
    uuid,
    patch,
}: {
    uuid: CertificationUUID;
    patch: Partial<TCertification>;
}) => {
    return (
        await axios.patch<TCertification>(`/api/v3/certification/${uuid}`, {
            partial_cert_obj: patch,
        })
    ).data;
};

export default function CertificationsTable({
    certs,
    roles,
    selectedKeys,
    onSelectionChange,
    isLoading,
    canEdit,
    visibilities = [
        CERTIFICATION_VISIBILITY.PUBLIC,
        CERTIFICATION_VISIBILITY.PRIVATE,
        CERTIFICATION_VISIBILITY.SCHEDULE,
    ],
    defaultColumns = [
        "name",
        "description",
        "max_level",
        "seconds_valid_for",
        "visible_to",
        "documents",
        "visibility",
        "prerequisites",
        "delete",
    ],
    extraColumns = [],
    customColumnComponents = {},
}: {
    certs: TCertification[];
    roles: TUserRole[];
    selectedKeys: Selection;
    onSelectionChange: (selectedKeys: Selection) => void;
    isLoading: boolean;
    canEdit: boolean;
    visibilities?: CERTIFICATION_VISIBILITY[];
    defaultColumns?: string[];
    extraColumns?: { name: string; id: string }[];
    customColumnComponents?: {
        [column_id: string]: (item: TCertification) => React.ReactNode;
    };
}) {
    const columns = baseColumns.concat(extraColumns);
    // The set of columns that are visible
    const [visibleColumns, setVisibleColumns] = React.useState<Selection>(
        new Set(defaultColumns),
    );
    const [search, setSearch] = React.useState<string>("");

    // Edit modal
    const [editCert, setEditCert] = React.useState<TCertification | undefined>(
        undefined,
    ); // the certification being edited
    const [isNew, setIsNew] = React.useState<boolean>(false); // whether editing or creating cert
    const [isOpen, setIsOpen] = React.useState<boolean>(false); // whether modal is open

    // Edit docs modal
    const [certOpenDoc, setCertOpenDoc] = React.useState<TCertification>(); // the certification with edited docs
    const [docOpen, setDocOpen] = React.useState<boolean>(false); // whether doc edit modal is open
    const [prereqOpen, setPrereqOpen] = React.useState<boolean>(false); // whether prereq edit modal is open


    const vfilterCerts = certs.filter(c => visibilities.includes(c.visibility));

    // A fuse instance for filtering the content, memoized to prevent
    // unnecessary reinitialization on every render but updated when the
    // content changes
    const fuse = React.useMemo(() => {
        return new Fuse(vfilterCerts, {
            keys: [
                "name",
                "description"
            ],
            threshold: 0.3
        });
    }, [vfilterCerts]);

    // The list of items after filtering and sorting
    const filteredCerts = React.useMemo(() => {
        if (search) {
            return fuse.search(search).map((result) => result.item);
        } else {
            return vfilterCerts;
        }
    }, [vfilterCerts, fuse, search]);

    const numCerts = vfilterCerts.length;

    const onInputChange = React.useCallback((value: string) => {
        setSearch(value);
    }, []);

    const onSearchClear = React.useCallback(() => {
        setSearch("");
        // Consider scroll to top
    }, []);

    const {
        isOpen: isDeleting,
        onOpen: onDelete,
        onOpenChange: onDeleteChange,
    } = useDisclosure();

    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: updateCertDocs,
        onSuccess: (obj: TCertification) => {
            queryClient.setQueryData(["certification", certOpenDoc?.uuid], obj);
            queryClient.setQueryData(
                ["certification"],
                (old: TCertification[]) => {
                    return old.map((certification) =>
                        certification.uuid === obj.uuid ? obj : certification,
                    );
                },
            );
            addToast({
                title: `Successfully updated certification ${certOpenDoc?.name}`,
                color: "success",
            });

            setDocOpen(false);
        },
        onError: (error) => {
            addToast({
                title: `Error: ${error.message}`,
                color: "danger",
            });
        },
    });

    return (
        <div className="flex flex-col max-h-full overflow-auto w-full">
            <div id="user-table-top-content" className="flex flex-col gap-4">
                <div className="flex justify-between gap-3 items-end">
                    <Input
                        isClearable
                        className="w-full sm:max-w-[44%] text-for"
                        placeholder="Search..."
                        startContent={<SearchIcon className="size-6" />}
                        value={search}
                        onClear={onSearchClear}
                        onValueChange={onInputChange}
                        isDisabled={isLoading}
                        classNames={{
                            input: "placeholder:text-foreground-200 text-medium",
                        }}
                    />
                    {/* Small screens: compact controls */}
                    <div className="flex sm:hidden gap-2">
                            <ColumnSelect
                                columns={columns}
                                visibleColumns={visibleColumns}
                                setVisibleColumns={setVisibleColumns}
                                isLoading={isLoading}
                                isIconOnly
                            />
                            <Button
                                color="primary"
                                isDisabled={isLoading}
                                startContent={<PlusIcon className="size-6" />}
                                onPress={() => {
                                    setEditCert({
                                        uuid: crypto.randomUUID(),
                                        name: "",
                                        description: "",
                                        visibility:
                                            CERTIFICATION_VISIBILITY.PRIVATE,
                                        color: "",
                                        max_level: 0,
                                        seconds_valid_for: 0,
                                        documents: [],
                                        required_certifications: [],
                                    });
                                    setIsNew(true);
                                    setIsOpen(true);
                                }}
                            >
                                Create
                            </Button>
                    </div>

                    {/* sm and above: full controls */}
                    <div className="hidden sm:flex gap-3">
                        <Dropdown isDisabled={isLoading}>
                            <DropdownTrigger>
                                <Button
                                    endContent={
                                        <ChevronDownIcon className="size-6 text-small" />
                                    }
                                    variant="flat"
                                >
                                    Columns
                                </Button>
                            </DropdownTrigger>

                            <DropdownMenu
                                disallowEmptySelection
                                aria-label="Table Columns"
                                closeOnSelect={false}
                                selectedKeys={visibleColumns}
                                selectionMode="multiple"
                                onSelectionChange={setVisibleColumns}
                            >
                                {columns
                                    .filter((column) =>
                                        defaultColumns.includes(column.id),
                                    )
                                    .map((column) => (
                                        <DropdownItem
                                            key={column.id}
                                            className="capitalize"
                                        >
                                            {column.name}
                                        </DropdownItem>
                                    ))}
                            </DropdownMenu>
                        </Dropdown>

                        {canEdit && (
                            <Button
                                color="primary"
                                isDisabled={isLoading}
                                startContent={<PlusIcon className="size-6" />}
                                onPress={() => {
                                    setEditCert({
                                        uuid: crypto.randomUUID(),
                                        name: "",
                                        description: "",
                                        visibility:
                                            CERTIFICATION_VISIBILITY.PRIVATE,
                                        color: "",
                                        max_level: 0,
                                        seconds_valid_for: 0,
                                        documents: [],
                                        required_certifications: [],
                                    });
                                    setIsNew(true);
                                    setIsOpen(true);
                                }}
                            >
                                Create
                            </Button>
                        )}
                    </div>
                </div>
                <div className="flex justify-between items-center pb-2">
                    <span className="text-default-400 text-small">
                        {filteredCerts.length === numCerts
                            ? `Total ${numCerts} certifications`
                            : `Showing ${filteredCerts.length} of ${numCerts} certifications`}{" "}
                    </span>
                </div>
            </div>
            <MAKETable
                key={filteredCerts.length}
                content={filteredCerts}
                columns={columns}
                visibleColumns={visibleColumns}
                selectedKeys={selectedKeys}
                onSelectionChange={onSelectionChange}
                multiSelect={false}
                doubleClickAction={(uuid) => {
                    if (canEdit) {
                        let cert = certs.find((c) => c.uuid === uuid);
                        setEditCert(cert);
                        setIsNew(false);
                        setIsOpen(true);
                    }
                }}
                customColumnComponents={{
                    visible_to: (cert: TCertification) =>
                        cert.visible_to && cert.visible_to.length > 0 ? (
                            <UserRoleList
                                list={cert.visible_to}
                                roles={roles}
                                size="lg"
                            />
                        ) : (
                            "None"
                        ),
                    documents: (cert: TCertification) => (
                        <div className="flex justify-center">
                            <Button
                                variant="flat"
                                color="secondary"
                                onPress={() => {
                                    setCertOpenDoc(cert);
                                    setDocOpen(true);
                                }}
                                isIconOnly
                            >
                                <PencilSquareIcon className="size-6" />
                            </Button>
                        </div>
                    ),
                    name: (cert: TCertification) => (
                        <CertificationTag
                            cert_uuid={cert.uuid}
                            showVisibility
                            certifications={certs}
                        />
                    ),
                    seconds_valid_for: (cert: TCertification) => (
                        <div>
                            {cert.seconds_valid_for
                                ? relativeTimestampToString(
                                      cert.seconds_valid_for,
                                  )
                                : "Never"}
                        </div>
                    ),
                    max_level: (cert: TCertification) => (
                        <div>{cert.max_level || "None"}</div>
                    ),
                    prerequisites: (cert: TCertification) => {
                        if (canEdit) {
                            return (
                                <div className="flex justify-center">
                                    <Button
                                        variant="flat"
                                        color="primary"
                                        onPress={() => {
                                            setCertOpenDoc(cert);
                                            setPrereqOpen(true);
                                        }}
                                        isIconOnly
                                    >
                                        <BookmarkIcon className="size-6" />
                                    </Button>
                                </div>
                            );
                        } else {
                            return (
                                <div>
                                    {cert.required_certifications?.map(
                                        (prereq) => (
                                            <CertificationTag
                                                key={prereq.certification_uuid}
                                                cert_uuid={
                                                    prereq.certification_uuid
                                                }
                                                certifications={certs}
                                                level={prereq.required_level}
                                            />
                                        ),
                                    )}
                                </div>
                            );
                        }
                    },
                    delete: (cert: TCertification) => (
                        <Button
                            variant="flat"
                            color="danger"
                            onPress={() => {
                                setCertOpenDoc(cert);
                                onDelete();
                            }}
                            isIconOnly
                        >
                            <TrashIcon className="size-6" />
                        </Button>
                    ),
                    ...customColumnComponents,
                }}
                isLoading={isLoading}
                loadingContent={(ref) => (
                    <div className="flex w-full justify-center">
                        <Spinner color="white" ref={ref} />
                    </div>
                )}
            />

            {/* The key currently depends solely on the edited certification, meaning React does not update
                state variables upon close and reopen of the modal. This is potentially undesired behavior. */}
            {editCert && (
                <EditCertModal
                    key={"certedit-" + editCert.uuid}
                    certifications={certs}
                    cert={editCert}
                    isNew={isNew}
                    isOpen={isOpen}
                    onOpenChange={setIsOpen}
                />
            )}

            {certOpenDoc && (
                <EditDocsModal
                    key={"certdocedit-" + certOpenDoc.uuid}
                    element={certOpenDoc}
                    isOpen={docOpen}
                    onOpenChange={setDocOpen}
                    patchMutation={mutation}
                    roles={roles}
                />
            )}

            {certOpenDoc && (
                <RequiredCertsModal
                    mode="single"
                    key={"certdocprereq-" + certOpenDoc.uuid}
                    certifications={certs}
                    element={certOpenDoc}
                    parentKitCerts={undefined}
                    isOpen={prereqOpen}
                    onOpenChange={setPrereqOpen}
                    patchMutation={mutation}
                />
            )}

            {certOpenDoc && (
                <DeleteCertModal
                    key={"del-" + certOpenDoc.uuid}
                    cert={certOpenDoc}
                    isOpen={isDeleting}
                    onOpenChange={onDeleteChange}
                />
            )}
        </div>
    );
}
