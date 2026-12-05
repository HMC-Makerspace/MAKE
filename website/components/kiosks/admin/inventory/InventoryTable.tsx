import {
    Input,
    Selection,
    SortDescriptor,
    Button,
    DropdownTrigger,
    Dropdown,
    DropdownMenu,
    DropdownItem,
    Spinner,
    Tooltip,
    useDisclosure,
    ButtonGroup,
} from "@heroui/react";
import { useInfiniteScroll } from "@heroui/use-infinite-scroll";
import {
    MagnifyingGlassIcon as SearchIcon,
    ChevronDownIcon,
    PlusIcon,
    FlagIcon,
} from "@heroicons/react/24/outline";
import {
    ITEM_ACCESS_DESCRIPTORS,
    ITEM_ACCESS_TYPE,
    ITEM_RELATIVE_QUANTITY,
    ITEM_ROLE,
    TInventoryItem,
} from "../../../../../common/inventory";
import MAKETable from "../../../Table";
import Fuse from "fuse.js";
import React from "react";
import { TUser, TUserRole } from "common/user";
import { TCertification, TRequiredCertificate } from "common/certification";
import { TRestockRequest } from "../../../../../common/restock";
import { API_SCOPE } from "../../../../../common/global.ts";
import {
    mergeAuthRoles,
    mergeRequiredCerts,
    verifyScopes,
    convertTimestampToDate,
} from "../../../../utils.tsx";
import clsx from "clsx";
import CertificationTag from "../certifications/CertificationTag";
import { UserRoleChip } from "../../../user/UserRoleChip.tsx";
import { TArea } from "common/area";
import ItemLocationChip from "./ItemLocationChip";
import ItemRoleIcon from "./ItemRoleIcon";
import RestockRequestModal from "../restock/RestockRequestModal";
import { GlobeAmericasIcon } from "@heroicons/react/24/solid";
import ItemInfo from "./ItemInfo.tsx";
import { UserRoleList } from "../../../user/UserRoleList.tsx";
import { CertificationList } from "../certifications/CertificationList.tsx";
import { ColumnSelect } from "../../../Table";
import { useMediaQuery } from "../../../../utils.tsx";

const baseColumns = [
    // { name: "UUID", id: "uuid" },
    { name: "Type", id: "role" },
    { name: "Name", id: "name" },
    { name: "Long Name", id: "long_name" },
    { name: "Access Type", id: "access_type" },
    // { name: "Quantity", id: "quantity" },
    // { name: "Available", id: "available" },
    { name: "Quantity", id: "quantity_ratio" },
    { name: "Locations", id: "locations" },
    { name: "Required Certs", id: "required_certifications" },
    { name: "Required Roles", id: "available_to" },
    { name: "Visibility", id: "visible_to" },
    { name: "Kit Contents", id: "kit_contents" },
    { name: "Keywords", id: "keywords" },
    { name: "Serial Number", id: "serial_number" },
    { name: "Reorder URL", id: "reorder_url" },
    {
        name: "Last Audit Date",
        id: "last_audit_date",
        sortable: true,
        sortValue: (item: TInventoryItem) =>
            item.audit_logs?.[0]?.timestamp ?? null,
    },
];

export default function InventoryTable({
    requestingUser,
    scopes = [],
    inventory,
    roles,
    certifications,
    areas,
    restocks,
    selectedKeys,
    onSelectionChange,
    doubleClickAction,
    multiSelect = true,
    isLoading,
    extraColumns = [],
    defaultColumns,
    customColumnComponents,
    showsKitContents = false,
    editable = false,
    emptyContent,
    onCreate = undefined,
}: {
    requestingUser?: TUser;
    scopes?: API_SCOPE[];
    inventory: TInventoryItem[];
    roles: TUserRole[];
    certifications: TCertification[];
    areas: TArea[];
    restocks?: TRestockRequest[];
    selectedKeys: Selection;
    onSelectionChange: (selectedKeys: Selection) => void;
    doubleClickAction?: (key: React.Key) => void;
    multiSelect?: boolean;
    isLoading: boolean;
    extraColumns?: { name: string; id: string }[];
    defaultColumns?: string[];
    customColumnComponents?: {
        [column_id: string]: (item: TInventoryItem) => React.ReactNode;
    };
    showsKitContents?: boolean;
    emptyContent?: string;
    editable?: boolean;
    onCreate?: (state: boolean) => void;
}) {
    const isMobile = useMediaQuery("(max-width: 640px)");

    // The set of columns that are visible
    const [visibleColumns, setVisibleColumns] = React.useState<Selection>(
        new Set(defaultColumns),
    );

    React.useEffect(() => {
        if (defaultColumns) return;

        setVisibleColumns(
            new Set(
                isMobile
                    ? ["role", "name", "locations"]
                    : [
                          "role",
                          "name",
                          "quantity_ratio",
                          "locations",
                          "required_certifications",
                          "available_to",
                      ],
            ),
        );
    }, [isMobile, defaultColumns]);

    // Location filtering dropdown menu
    const [searchableLocations, setSearchableLocations] =
        React.useState<Selection>(new Set());
    const [search, setSearch] = React.useState<string>("");

    const columns = baseColumns.concat(extraColumns);

    // A fuse instance for filtering the content, memoized to prevent
    // unnecessary reinitialization on every render but updated when the
    // content changes
    const fuse = React.useMemo(() => {
        return new Fuse(inventory, {
            keys: [
                "name",
                "long_name",
                "keywords",
                "role",
                "locations.container",
                "locations.specific",
                "kit_contents"
            ],
            getFn: (obj, key) => {
                if (key == "kit_contents") {
                    let fullKitContents = [];
                    for (let contentUUID of obj.kit_contents ?? []) {
                        let item = inventory.find(k => k.uuid == contentUUID);
                        fullKitContents.push(`${item?.name} ${item?.long_name ?? ""} ${item?.keywords ?? ""}`)
                    }
                    return fullKitContents;
                }

                return obj[key as keyof TInventoryItem] as string;
            },
            threshold: 0.3,
            distance: 50000
        });
    }, [inventory]);

    // The list of items after filtering and sorting
    const filteredItems = React.useMemo(() => {
        let tempInventory: TInventoryItem[];
        if (search) {
            tempInventory = fuse.search(search).map((result) => result.item);
        } else {
            tempInventory = inventory;
        }
        // All items are shown if either all or no locations are selected
        if (searchableLocations === "all") {
            return tempInventory;
        } else if (searchableLocations.size === 0) {
            return tempInventory;
        } else {
            // Iterates through searchableLocations array to find math with item location uuid
            return tempInventory.filter((item) =>
                item.locations.some((location) =>
                    searchableLocations.has(location.area),
                ),
            );
        }
    }, [inventory, fuse, search, searchableLocations]);

    const numItems = inventory.length;

    const onInputChange = React.useCallback((value: string) => {
        setSearch(value);
    }, []);

    const modifiedSelectionChange = (selectedKeys: Selection) => {
        // If the selection changes, we won't be creating a new user
        if (onCreate) onCreate(false);
        if (selectedKeys === "all") {
            onSelectionChange(new Set(filteredItems.map((i) => i.uuid)));
        } else {
            onSelectionChange(selectedKeys);
        }
    };

    const createItem = () => {
        onSelectionChange(new Set());
        if (onCreate) onCreate(true);
    };
    const DEFAULT_ITEM: TInventoryItem = {
        uuid: "",
        name: "",
        role: ITEM_ROLE.TOOL,
        quantity: 0,
        available: 0,
        access_type: ITEM_ACCESS_TYPE.USE_IN_SPACE,
        locations: [],
    };

    const selectedItem =
        selectedKeys == "all"
            ? DEFAULT_ITEM
            : (inventory.filter((item) => selectedKeys.has(item.uuid))[0] ??
              DEFAULT_ITEM);

    // Modal state for restock request form
    const {
        isOpen: restockIsOpen,
        onOpen: restockOnOpen,
        onOpenChange: restockOnOpenChange,
    } = useDisclosure();

    const restockSelfAccess =
        scopes &&
        scopes.length !== 0 &&
        verifyScopes(scopes, [API_SCOPE.CREATE_RESTOCK_BY_SELF]);
    const restockOtherAccess =
        scopes &&
        scopes.length !== 0 &&
        verifyScopes(scopes, [API_SCOPE.CREATE_RESTOCK_FOR_USER]);
    const restockButtonAccess = restockSelfAccess || restockOtherAccess;

    return (
        <div className="flex flex-col max-h-full overflow-auto w-full">
            <div
                id="inventory-table-top-content"
                className="flex flex-col gap-4"
            >
                <div className="flex justify-between gap-3 items-end">
                    <Input
                        isClearable
                        className="w-full sm:max-w-[44%]"
                        placeholder="Search..."
                        startContent={<SearchIcon className="size-6" />}
                        value={search}
                        onClear={() => setSearch("")}
                        onValueChange={onInputChange}
                        isDisabled={isLoading}
                        classNames={{
                            input: "placeholder:text-foreground-200 text-medium",
                        }}
                    />
                    <div className="gap-3 sm:flex hidden ">
                        <div className="gap-3 sm:flex">
                            <Dropdown isDisabled={isLoading}>
                                <DropdownTrigger>
                                    <Button
                                        endContent={
                                            <GlobeAmericasIcon className="size-6 text-small" />
                                        }
                                        variant="flat"
                                        tabIndex={-1}
                                    >
                                        Locations
                                    </Button>
                                </DropdownTrigger>
                                <DropdownMenu
                                    aria-label="Locations"
                                    closeOnSelect={false}
                                    selectionMode="multiple"
                                    selectedKeys={searchableLocations}
                                    onSelectionChange={setSearchableLocations}
                                >
                                    {areas.map((area) => (
                                        <DropdownItem
                                            key={area.uuid}
                                            className="capitalize"
                                        >
                                            {area.name}
                                        </DropdownItem>
                                    ))}
                                </DropdownMenu>
                            </Dropdown>
                            <Dropdown isDisabled={isLoading}>
                                <DropdownTrigger>
                                    <Button
                                        endContent={
                                            <ChevronDownIcon className="size-6 text-small" />
                                        }
                                        variant="flat"
                                        tabIndex={-1}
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
                                    {columns.map((column) => (
                                        <DropdownItem
                                            key={column.id}
                                            className="capitalize"
                                        >
                                            {column.name}
                                        </DropdownItem>
                                    ))}
                                </DropdownMenu>
                            </Dropdown>
                        </div>

                        {restockButtonAccess && (
                            <Tooltip
                                content="Select an item to restock"
                                color="warning"
                                delay={300}
                                isDisabled={selectedItem.name !== ""}
                            >
                                <Button
                                    startContent={
                                        <FlagIcon className="size-6" />
                                    }
                                    disableAnimation={selectedItem.name === ""}
                                    onPress={() =>
                                        selectedItem.name === ""
                                            ? undefined
                                            : restockOnOpen()
                                    }
                                    className={
                                        selectedItem.name === ""
                                            ? "!opacity-disabled !cursor-default"
                                            : ""
                                    }
                                >
                                    Restock
                                </Button>
                            </Tooltip>
                        )}

                        {editable && (
                            <Button
                                color="primary"
                                isDisabled={isLoading}
                                startContent={<PlusIcon className="size-6" />}
                                onPress={createItem}
                            >
                                Create
                            </Button>
                        )}
                    </div>
                    <div className="sm:hidden block flex flex-row gap-3">
                        <ButtonGroup>
                            <Dropdown>
                                <DropdownTrigger>
                                    <Button variant="faded" isIconOnly>
                                        <GlobeAmericasIcon className="size-6 text-small" />
                                    </Button>
                                </DropdownTrigger>
                                <DropdownMenu
                                    aria-label="Locations"
                                    closeOnSelect={false}
                                    selectionMode="multiple"
                                    selectedKeys={searchableLocations}
                                    onSelectionChange={setSearchableLocations}
                                >
                                    {areas.map((area) => (
                                        <DropdownItem
                                            key={area.uuid}
                                            className="capitalize"
                                        >
                                            {area.name}
                                        </DropdownItem>
                                    ))}
                                </DropdownMenu>
                            </Dropdown>

                            <ColumnSelect
                                columns={columns}
                                visibleColumns={visibleColumns}
                                setVisibleColumns={setVisibleColumns}
                                isLoading={isLoading}
                                isIconOnly
                            />
                            {restockButtonAccess && editable ? (
                                // Both actions available: dropdown
                                <Dropdown>
                                    <DropdownTrigger>
                                        <Button isIconOnly variant="faded">
                                            <ChevronDownIcon className="size-6" />
                                        </Button>
                                    </DropdownTrigger>
                                    <DropdownMenu>
                                        <DropdownItem
                                            key="restock"
                                            startContent={
                                                <FlagIcon className="size-6" />
                                            }
                                            isDisabled={
                                                selectedItem.name === ""
                                            }
                                            onPress={restockOnOpen}
                                            description={
                                                selectedItem.name === ""
                                                    ? "Select an item to restock"
                                                    : undefined
                                            }
                                        >
                                            Restock
                                        </DropdownItem>

                                        <DropdownItem
                                            key="create"
                                            color="primary"
                                            startContent={
                                                <PlusIcon className="size-6" />
                                            }
                                            isDisabled={isLoading}
                                            onPress={createItem}
                                            className="bg-primary text-primary-foreground"
                                        >
                                            Create
                                        </DropdownItem>
                                    </DropdownMenu>
                                </Dropdown>
                            ) : (
                                <>
                                    {/* Only Restock available */}
                                    {restockButtonAccess && (
                                        <Tooltip
                                            content="Select an item to restock"
                                            color="warning"
                                            delay={300}
                                            isDisabled={
                                                selectedItem.name !== ""
                                            }
                                        >
                                            <Button
                                                isIconOnly
                                                variant="faded"
                                                startContent={
                                                    <FlagIcon className="size-6" />
                                                }
                                                isDisabled={
                                                    selectedItem.name === ""
                                                }
                                                onPress={restockOnOpen}
                                            />
                                        </Tooltip>
                                    )}

                                    {/* Only Create available */}
                                    {editable && (
                                        <Button
                                            isIconOnly
                                            color="primary"
                                            isDisabled={isLoading}
                                            onPress={createItem}
                                        >
                                            <PlusIcon className="size-6" />
                                        </Button>
                                    )}
                                </>
                            )}
                        </ButtonGroup>
                    </div>
                </div>
                <div className="flex justify-between items-center pb-2">
                    <span className="text-default-400 text-small">
                        {filteredItems.length === numItems
                            ? `Total ${numItems} items`
                            : `Showing ${filteredItems.length} of ${numItems} items`}
                    </span>
                </div>
            </div>
            <MAKETable
                content={
                    showsKitContents
                        ? filteredItems
                        : filteredItems.filter((item) => !item.parent_kit)
                }
                columns={columns}
                visibleColumns={visibleColumns}
                selectedKeys={selectedKeys}
                onSelectionChange={modifiedSelectionChange}
                doubleClickAction={doubleClickAction}
                multiSelect={multiSelect}
                showSelectionCheckboxes={false}
                emptyContent={emptyContent}
                customColumnComponents={{
                    // put stuff here
                    role: (i) => (
                        <Tooltip
                            content={i.role}
                            placement="left"
                            color="primary"
                            classNames={{
                                content: "capitalize",
                            }}
                        >
                            <div>
                                <ItemRoleIcon role={i.role} />
                            </div>
                        </Tooltip>
                    ),
                    quantity_ratio: (i) => {
                        if (i.quantity === ITEM_RELATIVE_QUANTITY.HIGH) {
                            return (
                                <div
                                    className={clsx(
                                        "bg-success-200 text-md text-success-foreground",
                                        "p-2 sm:px-4 rounded-lg min-w-12 w-fit text-center",
                                        "sm:min-w-16",
                                    )}
                                >
                                    High
                                </div>
                            );
                        } else if (i.quantity === ITEM_RELATIVE_QUANTITY.LOW) {
                            return (
                                <div
                                    className={clsx(
                                        "bg-danger-300 text-md text-danger-foreground",
                                        "p-2 sm:px-4 rounded-lg min-w-12 w-fit text-center",
                                        "sm:min-w-16",
                                    )}
                                >
                                    Low
                                </div>
                            );
                        } else {
                            return (
                                <div
                                    className={clsx(
                                        "bg-default-200 text-md text-default-foreground",
                                        "p-2 sm:px-4 rounded-lg min-w-12 w-fit text-center",
                                        "sm:min-w-16",
                                    )}
                                >
                                    {i.available}
                                    {" / "}
                                    {i.quantity}
                                </div>
                            );
                        }
                    },
                    locations: (i) => (
                        <div className="flex flex-col gap-2 min-w-max">
                            {i.parent_kit
                                ? (() => {
                                      let parent_kit = inventory.find(
                                          (k) => k.uuid == i.parent_kit,
                                      );

                                      return parent_kit?.locations.map(
                                          (location, index) => (
                                              <ItemLocationChip
                                                  key={`${i.uuid}-location-${index}`}
                                                  location={{
                                                      area: location.area,
                                                      specific: `In ${parent_kit?.name}`,
                                                      container: "",
                                                  }}
                                                  areas={areas}
                                                  kit
                                              />
                                          ),
                                      );
                                  })()
                                : i.locations.map((location, index) => (
                                      <ItemLocationChip
                                          key={`${location.area}-${index}`}
                                          location={location}
                                          areas={areas}
                                      />
                                  ))}
                        </div>
                    ),
                    required_certifications: (i) => (
                        <CertificationList
                            certifications={certifications}
                            list={mergeRequiredCerts(
                                i.required_certifications,
                                inventory.find((k) => k.uuid == i.parent_kit)
                                    ?.required_certifications,
                            )}
                            size="sm"
                            // Only anchor if the table is on the home page
                            anchor={!editable && !multiSelect}
                        />
                    ),
                    available_to: (i) => (
                        <UserRoleList
                            list={mergeAuthRoles(i.available_to,
                                inventory.find(k => k.uuid == i.parent_kit)?.available_to
                            )}
                            roles={roles}
                            size="lg"
                        />
                    ),
                    visible_to: (i) => (
                        <UserRoleList
                            list={mergeAuthRoles(i.visible_to,
                                inventory.find(k => k.uuid == i.parent_kit)?.visible_to
                            )}
                            roles={roles}
                            size="lg"
                        />
                    ),
                    kit_contents: (i) => (
                        <div className="flex flex-col gap-1 overflow-auto max-w-1/2">
                            {i.kit_contents?.map((content) => (
                                <div key={i.uuid + "-item-" + content}>
                                    <ItemInfo
                                        item_data={inventory.find(a => a.uuid == content)}
                                        inventory={inventory}
                                        areas={areas}
                                        certs={certifications}
                                    />
                                </div>
                            ))}
                        </div>
                    ),
                    access_type: (i) => (
                        <div className="text-default-700 bg-default-200 p-2 rounded-md flex justify-center align-center">
                            {
                                ITEM_ACCESS_DESCRIPTORS.find(
                                    (descriptor) =>
                                        descriptor.type === i.access_type,
                                )?.label
                            }
                        </div>
                    ),
                    keywords: (i) => i.keywords?.join(", "),
                    last_audit_date: (i) => (
                        <div>
                            {convertTimestampToDate(
                                i.audit_logs?.[0]?.timestamp,
                            )}
                        </div>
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

            {restocks && restockIsOpen && (
                <RestockRequestModal
                    requestingUser={requestingUser}
                    restocks={restocks}
                    restockSelected={selectedItem}
                    editIsOpen={restockIsOpen}
                    editOnOpenChange={restockOnOpenChange}
                    inventory={inventory}
                    type={
                        restockSelfAccess && restockOtherAccess
                            ? "both"
                            : restockSelfAccess
                              ? "create_self"
                              : "create_other"
                    }
                />
            )}
        </div>
    );
}
