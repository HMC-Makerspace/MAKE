import {
    addToast,
    Button,
    ButtonGroup,
    closeToast,
    Divider,
    Form,
    Input,
    NumberInput,
    Snippet,
    Textarea,
    Tooltip,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import clsx from "clsx";
import {
    InventoryItemUUID,
    TInventoryItem,
    ITEM_ROLE,
    ITEM_ACCESS_TYPE,
    ITEM_RELATIVE_QUANTITY,
    ITEM_ACCESS_DESCRIPTORS,
} from "../../../../../common/inventory";
import React, { useState } from "react";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TCertification } from "common/certification";
import {
    CheckIcon,
    MinusIcon,
    TrashIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import {
    BookmarkIcon,
    UserIcon,
    GlobeAmericasIcon,
    ArrowPathRoundedSquareIcon,
    PlusIcon,
    BriefcaseIcon,
    EyeIcon,
    MagnifyingGlassIcon,
} from "@heroicons/react/24/solid";
import { TUserRole } from "common/user";
import ItemRoleIcon from "./ItemRoleIcon";
import RequiredCertsModal from "../certifications/RequiredCertsModal";
import { RequiredRolesModal } from "../../../RequiredRoles";
import { motion } from "motion/react";
import ItemQuantityIcon from "./ItemQuantityIcon";
import ItemLocationModal from "./ItemLocationModal";
import { TArea } from "common/area";
import InventoryAuditModal from "./InventoryAuditModal";
import InventoryAuditLogsModal from "./InventoryAuditLogsModal";
import KitEditorModal from "./KitEditorModal";
import { mergeRequiredCerts } from "../../../../utils";

// Define the mutation function that will run when the form is submitted
const createUpdateItem = async ({
    data,
    isNew,
}: {
    data: TInventoryItem;
    isNew: boolean;
}) => {
    if (isNew) {
        return (
            await axios.post<TInventoryItem>("/api/v3/inventory", {
                item_obj: data,
            })
        ).data;
    } else {
        return (
            await axios.put<TInventoryItem>(`/api/v3/inventory`, {
                item_obj: data,
            })
        ).data;
    }
};

const patchItem = async ({
    uuid,
    patch,
}: {
    uuid: InventoryItemUUID;
    patch: Partial<TInventoryItem>;
}) => {
    return (
        await axios.patch<TInventoryItem>(`/api/v3/inventory/${uuid}`, {
            partial_item_obj: patch,
        })
    ).data;
};

const deleteItem = async ({ item_uuid }: { item_uuid: string }) => {
    return (await axios.delete(`/api/v3/inventory/${item_uuid}`)).data;
};

const UNCHANGEABLE_ROLES = [ITEM_ROLE.MACHINE, ITEM_ROLE.AREA, ITEM_ROLE.KIT];

export default function ItemEditorForm({
    item,
    certs,
    roles,
    areas,
    items,
    isMultiple,
    isDisabled,
    isNew,
    onUpdate = () => {},
    setSelectedItem,
}: {
    item: TInventoryItem;
    certs: TCertification[];
    roles: TUserRole[];
    areas: TArea[];
    items: TInventoryItem[];
    isMultiple: boolean;
    isDisabled: boolean;
    isNew: boolean;
    onUpdate?: (isNew: boolean) => void; // Function to run when the item is updated
    setSelectedItem: (s: Set<string>) => void;
}) {
    const [UUID, setUUID] = React.useState<string>(
        isNew ? crypto.randomUUID() : item.uuid,
    );

    const queryClient = useQueryClient();

    const mutation = useMutation({
        mutationFn: createUpdateItem,
        onSuccess: (result: TInventoryItem, variables) => {
            queryClient.setQueryData(["inventory", UUID], result);
            queryClient.setQueryData(["inventory"], (old: TInventoryItem[]) => {
                if (isNew) {
                    return [...old, result];
                } else {
                    return old.map((i) => (i.uuid === UUID ? result : i));
                }
            });
            addToast({
                title: `Successfully ${isNew ? "created" : "updated"} item${isMultiple ? "s" : ""}`,
                color: "success",
            });
            setHasEdits(false);
            onUpdate(variables.isNew);
        },
        onError: (error) => {
            addToast({
                title: `Error: ${error.message}`,
                color: "danger",
            });
            setHasEdits(false);
        },
    });

    const onSubmit = React.useCallback(
        (e: React.FormEvent<HTMLFormElement>) => {
            // Prevent default browser page refresh.
            e.preventDefault();

            // If something is wrong, don't submit.
            if (isDisabled) return;

            // Get form data as an object.
            const data = new FormData(e.currentTarget);

            let quantity = parseInt(data.get("quantity") as string);
            let available = item.available;

            if (
                Math.abs(quantity) / quantity !=
                Math.abs(item.quantity) / item.quantity
            ) {
                // quantity type change
                available = quantity;
            }

            const new_item: TInventoryItem = {
                uuid: UUID,
                name: data.get("name") as string,
                long_name: data.get("long_name") as string,
                role: data.get("role") as ITEM_ROLE,
                access_type: parseInt(
                    data.get("access_type") as string,
                ) as ITEM_ACCESS_TYPE,
                locations: item.locations || [],
                reorder_url: data.get("reorder_url") as string,
                serial_number: data.get("serial_number") as string,
                keywords:
                    (data.get("keywords") as string)
                        ?.split(",")
                        .map((i) => i.trim()) ?? [],
                checkout_disclaimer:
                    (data.get("checkout_disclaimer") as string) || undefined,
                return_disclaimer:
                    (data.get("return_disclaimer") as string) || undefined,
                required_certifications: item.required_certifications || [],
                available_to: item.available_to || [],
                visible_to: item.visible_to || [],
                quantity: quantity,
                available: available,
                audit_logs: [
                    {
                        timestamp: Date.now() / 1000,
                    },
                    ...(item.audit_logs ?? []),
                ],
                linked_uuid: item.linked_uuid,
            };

            // Reset the mutation (clears any previous errors)
            mutation.reset();
            // Run the mutation
            mutation.mutate({ data: new_item, isNew: isNew });
        },
        [isDisabled, item, UUID],
    );

    const placeholder = (text: string) =>
        item.uuid || isNew ? text : `Select an item`;

    const [hasEdits, setHasEdits] = useState(false);

    const defaultEdit = () => setHasEdits(true);

    const patchMutation = function (successExtras: (toastID: string) => void) {
        return useMutation({
            mutationFn: patchItem,
            onSuccess: (obj: TInventoryItem) => {
                queryClient.setQueryData(["inventory", obj.uuid], obj);
                queryClient.setQueryData(
                    ["inventory"],
                    (old: TInventoryItem[]) => {
                        return old.map((i) => (i.uuid === obj.uuid ? obj : i));
                    },
                );
                const toast = addToast({
                    title: `Successfully ${isNew ? "created" : "updated"} item${isMultiple ? "s" : ""}`,
                    color: "success",
                });
                successExtras(toast ?? "");
            },
            onError: (error) => {
                alert(`Error: ${error.message}`);
            },
        });
    };

    const deleteMutation = useMutation({
        mutationFn: deleteItem,
        onSuccess: (data, variables) => {
            queryClient.setQueryData(["inventory"], (old: TInventoryItem[]) =>
                old.filter((i) => i.uuid !== variables.item_uuid),
            );
            addToast({
                title: `Successfully deleted item`,
                color: "success",
            });
            setHasEdits(false);
        },
        onError: (error) => {
            addToast({
                title: `Error: ${error.message}`,
                color: "danger",
            });
        },
    });

    const [reqcertsOpen, setReqcertsOpen] = React.useState<boolean>(false); // whether reqcerts edit modal is open
    const [acrolesOpen, setAcrolesOpen] = React.useState<boolean>(false); // whether accessor roles edit modal is open
    const [vwrolesOpen, setVwrolesOpen] = React.useState<boolean>(false); // whether viewer roles edit modal is open
    const [locationEditorOpen, setLocationEditorOpen] =
        React.useState<boolean>(false); // whether location editor modal is open
    const [invAuditOpen, setInvAuditOpen] = React.useState<boolean>(false); // whether new inventory audit modal is open
    const [invAuditLogsOpen, setInvAuditLogsOpen] = React.useState<boolean>(false); // whether inventory audit logs modal is open
    const [kitEditorOpen, setKitEditorOpen] = React.useState<boolean>(false); // whether kit content edit modal is open

    const reqcertsMutation = patchMutation(() => setReqcertsOpen(false));
    const acrolesMutation = patchMutation(() => setAcrolesOpen(false));
    const vwrolesMutation = patchMutation(() => setVwrolesOpen(false));
    const locationEditorMutation = patchMutation(() =>
        setLocationEditorOpen(false),
    );
    const inventoryAuditMutation = patchMutation((toast) => {
        setInvAuditOpen(false);
        closeToast(toast); // remove previous toast
        addToast({
            title: "Successfully audited item",
            color: "success",
        });
    });
    const kitEditorMutation = patchMutation(() => setKitEditorOpen(false));
    const kitContentMutation = patchMutation((toast) => {
        closeToast(toast); // remove previous toast
    });

    const [isNumericQuantity, setQtype] = React.useState<boolean>(
        item.quantity >= 0,
    ); // type of quantity (true: numerical, false: categorical)

    const parent_kit = items.find(i => i.uuid == item.parent_kit);
    const mergedReqCerts = mergeRequiredCerts(item.required_certifications || [], parent_kit?.required_certifications || []);

    return (
        <>
            <Form
                onSubmit={onSubmit}
                className="overflow-auto h-full gap-0 relative items-center"
            >
                <div className="px-4 w-full pb-4 rounded-b-lg bg-default-50">
                    <Snippet
                        // Allow item uuid to be copied
                        variant="bordered"
                        color="default"
                        symbol={""}
                        size="md"
                        className="w-full text-default-500 relative h-14"
                        timeout={1000}
                        classNames={{
                            copyButton:
                                "absolute right-2 bg-default-200 hover:!bg-default-300",
                        }}
                    >
                        {UUID}
                    </Snippet>
                </div>

                <div
                    className={clsx(
                        "w-full grid grid-cols-2 gap-2",
                        " lg:grid-cols-1 overflow-auto",
                        "bg-content1 p-2 flex-1",
                    )}
                >
                    <Input // Name
                        type="text"
                        label="Item Name"
                        name="name"
                        placeholder={placeholder("Item Name")}
                        isDisabled={isDisabled}
                        isRequired
                        defaultValue={item.name}
                        onValueChange={defaultEdit}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            input: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-700",
                            ]),
                        }}
                    />
                    <Input // Long Name
                        type="text"
                        label="Long Name"
                        name="long_name"
                        placeholder={placeholder("Long Item Name")}
                        isDisabled={isDisabled}
                        defaultValue={item.long_name}
                        onValueChange={defaultEdit}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            input: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-700",
                            ]),
                        }}
                    />
                    <Select // Access Type
                        label="Access Type"
                        name="access_type"
                        placeholder={placeholder("Access Type")}
                        isDisabled={isDisabled}
                        isRequired
                        defaultSelectedKeys={
                            !item.uuid || isNew ? [] : [item.access_type + ""]
                        }
                        onSelectionChange={defaultEdit}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            value: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-500",
                            ]),
                        }}
                        className="w-full"
                    >
                        {ITEM_ACCESS_DESCRIPTORS.map((accessType) => (
                            <SelectItem key={accessType.type}>
                                {accessType.label}
                            </SelectItem>
                        ))}
                    </Select>
                    <div className="grid grid-cols-2 w-full gap-4 col-span-full">
                        <div className="flex flex-row gap-1">
                            {isNumericQuantity ? (
                                <NumberInput
                                    label="Quantity"
                                    name="quantity"
                                    placeholder={placeholder("Quantity")}
                                    isDisabled={isDisabled}
                                    isRequired
                                    defaultValue={
                                        isDisabled ? undefined : item.quantity
                                    }
                                    onValueChange={defaultEdit}
                                    minValue={0}
                                    variant="faded"
                                    color="primary"
                                    size="md"
                                    classNames={{
                                        input: clsx([
                                            "placeholder:text-default-500",
                                            "placeholder:italic",
                                            "text-default-700",
                                        ]),
                                    }}
                                />
                            ) : (
                                <Select
                                    label="Quantity"
                                    name="quantity"
                                    placeholder={placeholder("Quantity")}
                                    isDisabled={isDisabled}
                                    isRequired
                                    disallowEmptySelection
                                    defaultSelectedKeys={[
                                        (item.quantity < 0
                                            ? item.quantity
                                            : -2) + "",
                                    ]}
                                    onSelectionChange={defaultEdit}
                                    selectionMode={"single"}
                                    variant="faded"
                                    color="primary"
                                    size="md"
                                    labelPlacement="inside"
                                    classNames={{
                                        value: "text-default-500 min-h-[48px] content-center",
                                    }}
                                    renderValue={(selectedKeys) => {
                                        if (
                                            selectedKeys.length === 0 ||
                                            selectedKeys.length > 1
                                        ) {
                                            return ""; // Show placeholder
                                        } else {
                                            return (
                                                <div className="">
                                                    {selectedKeys[0].textValue}
                                                </div>
                                            );
                                        }
                                    }}
                                    showScrollIndicators={false}
                                >
                                    <SelectItem
                                        key={ITEM_RELATIVE_QUANTITY.HIGH}
                                        textValue={"High"}
                                    >
                                        <span className="flex gap-2 items-center">
                                            High
                                        </span>
                                    </SelectItem>
                                    <SelectItem
                                        key={ITEM_RELATIVE_QUANTITY.LOW}
                                        textValue={"Low"}
                                    >
                                        <span className="flex gap-2 items-center">
                                            Low
                                        </span>
                                    </SelectItem>
                                </Select>
                            )}

                            <motion.div
                                className="content-center"
                                initial={{
                                    color: isDisabled
                                        ? "hsl(var(--heroui-default-300))"
                                        : "hsl(var(--heroui-default-500))",
                                }}
                                whileHover={{
                                    color: isDisabled
                                        ? "hsl(var(--heroui-default-300))"
                                        : "hsl(var(--heroui-primary-600))",
                                }}
                                onClick={() => {
                                    if (isDisabled) return;
                                    setQtype(!isNumericQuantity);
                                    defaultEdit();
                                }}
                            >
                                <ItemQuantityIcon
                                    qtype={isNumericQuantity}
                                    className={`size-7 ${!isDisabled && "cursor-pointer"}`} // we don't care about the class "false" right.
                                    isDisabled={isDisabled}
                                />
                            </motion.div>
                        </div>
                        <Select
                            name="role"
                            placeholder={placeholder("Item type")}
                            defaultSelectedKeys={
                                !item.uuid
                                    ? []
                                    : isNew
                                      ? [ITEM_ROLE.MATERIAL]
                                      : [item.role]
                            }
                            onSelectionChange={defaultEdit}
                            isDisabled={
                                isDisabled ||
                                UNCHANGEABLE_ROLES.includes(item.role)
                            }
                            isRequired
                            disallowEmptySelection
                            selectionMode={"single"}
                            variant="faded"
                            color="primary"
                            label="Type"
                            labelPlacement="inside"
                            // Base classes
                            classNames={{
                                value: "text-default-500 min-h-[48px] content-center capitalize",
                            }}
                            renderValue={(selectedKeys) => {
                                if (
                                    selectedKeys.length === 0 ||
                                    selectedKeys.length > 1
                                ) {
                                    return ""; // Show placeholder
                                } else {
                                    return (
                                        <div className="">
                                            {selectedKeys[0].textValue}
                                        </div>
                                    );
                                }
                            }}
                            showScrollIndicators={false}
                        >
                            {(Object.values(ITEM_ROLE) as string[]).map(
                                (role) => {
                                    const unchangable =
                                        role !== ITEM_ROLE.KIT &&
                                        UNCHANGEABLE_ROLES.includes(
                                            role as ITEM_ROLE,
                                        );
                                    return (
                                        <SelectItem
                                            key={role}
                                            textValue={role}
                                            isReadOnly={unchangable}
                                        >
                                            <span
                                                className={clsx(
                                                    "flex gap-2 items-center capitalize",
                                                    unchangable &&
                                                        "text-default-400",
                                                )}
                                            >
                                                <ItemRoleIcon
                                                    role={role as ITEM_ROLE}
                                                />
                                                {role}
                                            </span>
                                        </SelectItem>
                                    );
                                },
                            )}
                        </Select>
                    </div>
                    <div className="grid grid-cols-2 w-full gap-4 col-span-full">
                        <Input
                            type="text"
                            label="Reorder URL"
                            name="reorder_url"
                            placeholder={placeholder("Reorder URL")}
                            isDisabled={isDisabled}
                            defaultValue={item.reorder_url}
                            onValueChange={defaultEdit}
                            variant="faded"
                            color="primary"
                            size="md"
                            classNames={{
                                input: clsx([
                                    "placeholder:text-default-500",
                                    "placeholder:italic",
                                    "text-default-700",
                                ]),
                            }}
                        />
                        <Input
                            type="text"
                            label="Serial Number"
                            name="serial_number"
                            placeholder={placeholder("Serial Number")}
                            isDisabled={isDisabled}
                            defaultValue={item.serial_number}
                            onValueChange={defaultEdit}
                            variant="faded"
                            color="primary"
                            size="md"
                            classNames={{
                                input: clsx([
                                    "placeholder:text-default-500",
                                    "placeholder:italic",
                                    "text-default-700",
                                ]),
                            }}
                        />
                    </div>
                    <Textarea
                        type="text"
                        label="Keywords"
                        name="keywords"
                        placeholder={placeholder(
                            "Search keywords separated by commas",
                        )}
                        isDisabled={isDisabled}
                        defaultValue={item.keywords?.join(", ")}
                        onValueChange={defaultEdit}
                        minRows={1}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            input: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-700",
                            ]),
                        }}
                    />

                    {item.role === ITEM_ROLE.KIT ? (
                        <Button
                            variant="flat"
                            color="primary"
                            onPress={() => !isNew && setKitEditorOpen(true)}
                            isDisabled={isDisabled}
                            className={clsx(isNew && "opacity-disabled")}
                            data-hover={!isNew && !isDisabled}
                        >
                            <div className="flex-1"></div>
                            <div className="flex-1 justify-center">
                                Kit Contents
                            </div>
                            <div className="flex-1 flex gap-2 items-center justify-end">
                                <BriefcaseIcon className="ml-4 size-7" />
                                {item.kit_contents?.length ?? 0}
                            </div>
                        </Button>
                    ) : (
                        <div className="flex flex-row items-center">
                            <Textarea
                                type="text"
                                label="Parent Kit"
                                name="parent_kit"
                                placeholder={placeholder("No parent kit")}
                                isDisabled={true}
                                defaultValue={parent_kit?.name}
                                minRows={1}
                                variant="faded"
                                color="primary"
                                size="md"
                                classNames={{
                                    input: clsx([
                                        "placeholder:text-default-500",
                                        "placeholder:italic",
                                        "text-default-700",
                                    ]),
                                }}
                            />

                            <Tooltip
                                content="View parent kit"
                                className="w-fit p-2"
                                delay={500}
                                closeDelay={150}
                                isDisabled={isDisabled}
                            >
                                <Button
                                    isIconOnly
                                    size="lg"
                                    color="primary"
                                    variant="flat"
                                    isDisabled={isDisabled || !item.parent_kit}
                                    onPress={() =>
                                        setSelectedItem(
                                            new Set([item.parent_kit ?? ""]),
                                        )
                                    }
                                    className="ml-2"
                                >
                                    <MagnifyingGlassIcon className="size-6" />{" "}
                                </Button>
                            </Tooltip>
                        </div>
                    )}

                    <Divider className="hidden sm:block h-[1px] bg-default-400" />
                    <Textarea
                        label="Checkout Disclaimer"
                        name="checkout_disclaimer"
                        placeholder={placeholder(
                            "A notice to display when this item is checked out",
                        )}
                        isDisabled={isDisabled}
                        defaultValue={item.checkout_disclaimer}
                        onValueChange={defaultEdit}
                        minRows={2}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            input: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-700",
                            ]),
                        }}
                    />
                    <Textarea
                        label="Return Disclaimer"
                        name="return_disclaimer"
                        placeholder={placeholder(
                            "A notice to display when this item is returned",
                        )}
                        isDisabled={isDisabled}
                        defaultValue={item.return_disclaimer}
                        onValueChange={defaultEdit}
                        minRows={2}
                        variant="faded"
                        color="primary"
                        size="md"
                        classNames={{
                            input: clsx([
                                "placeholder:text-default-500",
                                "placeholder:italic",
                                "text-default-700",
                            ]),
                        }}
                    />
                    <div className="w-full pb-2 rounded-t-lg flex flex-row gap-2">
                        <Button
                            size="md"
                            startContent={<PlusIcon className="size-5" />}
                            color="success"
                            isDisabled={isDisabled || isNew}
                            className="flex-1"
                            onPress={() => !isNew && setInvAuditOpen(true)}
                        >
                            New Audit
                        </Button>
                        <Button
                            size="md"
                            isDisabled={isDisabled || isNew}
                            isIconOnly
                            onPress={() => !isNew && setInvAuditLogsOpen(true)}
                        >
                            <ArrowPathRoundedSquareIcon className="size-5" />
                        </Button>
                    </div>
                </div>
                {/* <Divider className="hidden sm:block h-[1px] bg-default-400" /> */}
                <div className="px-4 w-full pt-4 pb-2 rounded-t-lg bg-default-50">
                    <ButtonGroup
                        size="lg"
                        fullWidth
                        className="min-w-full"
                        variant="bordered"
                    >
                        {/* <div className="flex justify-evenly"> */}
                        <Tooltip
                            content={
                                isNew
                                    ? "Create the item first, before editing locations."
                                    : "Locations"
                            }
                            className="w-fit p-2"
                            delay={500}
                            closeDelay={150}
                            isDisabled={isDisabled}
                        >
                            <Button
                                // variant="bordered"
                                color="primary"
                                onPress={() =>
                                    !isNew && setLocationEditorOpen(true)
                                }
                                // isIconOnly
                                isDisabled={isDisabled}
                                className={
                                    isNew ? "opacity-disabled px-2" : "px-2"
                                }
                                data-hover={!isNew && !isDisabled}
                            >
                                <GlobeAmericasIcon className="size-7" />
                                {isDisabled ? (
                                    <MinusIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : (
                                    (item.locations?.length ?? 0)
                                )}
                            </Button>
                        </Tooltip>

                        <Tooltip
                            content={
                                isNew
                                    ? "Create the item first, before editing required certifications."
                                    : "Required Certifications"
                            }
                            className="w-fit p-2"
                            delay={500}
                            closeDelay={150}
                            isDisabled={isDisabled}
                        >
                            <Button
                                // variant="flat"
                                color="primary"
                                onPress={() => !isNew && setReqcertsOpen(true)}
                                // isIconOnly
                                isDisabled={isDisabled}
                                className={
                                    isNew ? "opacity-disabled px-2" : "px-2"
                                }
                                data-hover={!isNew && !isDisabled}
                            >
                                <BookmarkIcon className="size-7" />
                                {isDisabled ? (
                                    <MinusIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : (
                                    mergedReqCerts.length
                                )}
                            </Button>
                        </Tooltip>

                        <Tooltip
                            content={
                                isNew
                                    ? "Create the item first, before editing accessor roles."
                                    : "Accessor Roles"
                            }
                            className="w-fit p-2"
                            delay={500}
                            closeDelay={150}
                            isDisabled={isDisabled}
                        >
                            <Button
                                // variant="flat"
                                color="primary"
                                onPress={() => !isNew && setAcrolesOpen(true)}
                                // isIconOnly
                                isDisabled={isDisabled}
                                className={
                                    isNew ? "opacity-disabled px-2" : "px-2"
                                }
                                data-hover={!isNew && !isDisabled}
                            >
                                <UserIcon className="size-7" />
                                {item.available_to &&
                                item.available_to.length > 0 ? (
                                    item.available_to.length
                                ) : item.available_to ? (
                                    <XMarkIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : isDisabled ? (
                                    <MinusIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : (
                                    <CheckIcon className="size-5 -ml-1.5 -mr-1" />
                                )}
                            </Button>
                        </Tooltip>

                        <Tooltip
                            content={
                                isNew
                                    ? "Create the item first, before editing viewer roles."
                                    : "Viewer Roles"
                            }
                            className="w-fit p-2"
                            delay={500}
                            closeDelay={150}
                            isDisabled={isDisabled}
                        >
                            <Button
                                // variant="flat"
                                color="primary"
                                onPress={() => !isNew && setVwrolesOpen(true)}
                                // isIconOnly
                                isDisabled={isDisabled}
                                className={
                                    isNew ? "opacity-disabled px-2" : "px-2"
                                }
                                data-hover={!isNew && !isDisabled}
                            >
                                <EyeIcon className="size-7" />
                                {item.visible_to &&
                                item.visible_to.length > 0 ? (
                                    item.visible_to.length
                                ) : item.visible_to ? (
                                    <XMarkIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : isDisabled ? (
                                    <MinusIcon className="size-5 -ml-1.5 -mr-1" />
                                ) : (
                                    <CheckIcon className="size-5 -ml-1.5 -mr-1" />
                                )}
                            </Button>
                        </Tooltip>
                        {/* </div> */}
                    </ButtonGroup>
                </div>
                <div className="px-4 w-full bg-default-50 rounded-b-lg pb-4">
                    <div className="w-full mt-auto col-span-2 flex flex-row gap-2">
                        <Button
                            size="lg"
                            className="w-full"
                            isDisabled={!hasEdits}
                            isLoading={mutation.isPending}
                            color={"primary"}
                            variant="shadow"
                            type="submit"
                        >
                            {isNew
                                ? "Create Item"
                                : isMultiple
                                  ? "Apply Batch Edit"
                                  : hasEdits
                                    ? "Save"
                                    : "Saved"}
                        </Button>
                        <Button
                            isIconOnly
                            size="lg"
                            color="danger"
                            variant="flat"
                            isDisabled={isDisabled || isNew}
                            isLoading={deleteMutation.isPending}
                            onPress={() =>
                                deleteMutation.mutate({ item_uuid: UUID })
                            }
                        >
                            <TrashIcon className="size-5" />
                        </Button>
                    </div>
                </div>
            </Form>

            <RequiredCertsModal
                mode="single"
                key={"certreq-" + item.uuid}
                certifications={certs}
                element={item}
                parentKitCerts={parent_kit?.required_certifications}
                isOpen={reqcertsOpen}
                onOpenChange={setReqcertsOpen}
                patchMutation={reqcertsMutation}
            />
            <RequiredRolesModal
                type="available_to"
                key={"acroleauth-" + item.uuid}
                element={item}
                roles={roles}
                isOpen={acrolesOpen}
                onOpenChange={setAcrolesOpen}
                patchMutation={acrolesMutation}
            />
            <RequiredRolesModal
                type="visible_to"
                key={"vwroleauth-" + item.uuid}
                element={item}
                roles={roles}
                isOpen={vwrolesOpen}
                onOpenChange={setVwrolesOpen}
                patchMutation={vwrolesMutation}
            />
            <ItemLocationModal
                key={"locedit-" + item.uuid}
                element={item}
                areas={areas}
                isOpen={locationEditorOpen}
                onOpenChange={setLocationEditorOpen}
                patchMutation={locationEditorMutation}
            />
            <InventoryAuditModal
                key={"invaudit-" + item.uuid}
                item={item}
                isOpen={invAuditOpen}
                onOpenChange={setInvAuditOpen}
                patchMutation={inventoryAuditMutation}
            />
            <InventoryAuditLogsModal
                key={"invauditlogs-" + item.uuid}
                item={item}
                isOpen={invAuditLogsOpen}
                onOpenChange={setInvAuditLogsOpen}
            />
            <KitEditorModal
                key={"kitedit-" + item.uuid}
                element={item}
                items={items}
                isOpen={kitEditorOpen}
                onOpenChange={setKitEditorOpen}
                kitPatchMutation={kitEditorMutation}
                contentPatchMutation={kitContentMutation}
                setSelectedItem={setSelectedItem}
            />
        </>
    );
}
