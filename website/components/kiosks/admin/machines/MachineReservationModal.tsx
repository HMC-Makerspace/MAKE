import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    Select,
    SelectItem,
    ModalFooter,
    Button,
    Checkbox,
} from "@heroui/react";
import { UseMutationResult } from "@tanstack/react-query";
import {
    ITEM_ACCESS_DESCRIPTORS,
    ITEM_ACCESS_TYPE,
} from "../../../../../common/inventory";
import { TMachine, MachineUUID } from "common/machine";
import { useState } from "react";

const relevantAccess = ITEM_ACCESS_DESCRIPTORS.filter(
    (d) =>
        d.type === ITEM_ACCESS_TYPE.CHECKOUT_IN_SPACE ||
        d.type == ITEM_ACCESS_TYPE.CHECKOUT_TAKE_HOME,
) as {
    type:
        | ITEM_ACCESS_TYPE.CHECKOUT_IN_SPACE
        | ITEM_ACCESS_TYPE.CHECKOUT_TAKE_HOME;
    label: string;
    description: string;
}[];

function AccessSelector({
    reservationType,
    setReservationType,
    setHasEdits,
}: {
    reservationType?: ITEM_ACCESS_TYPE;
    setReservationType: (newType?: TMachine["reservation_type"]) => void;
    setHasEdits: (edits: boolean) => void;
}) {
    console.log("res", reservationType);
    return (
        <Select
            items={relevantAccess}
            label="Status"
            labelPlacement="inside"
            placeholder="Select a status"
            className="opacity-100 col-span-3"
            selectedKeys={
                reservationType && [
                    ITEM_ACCESS_DESCRIPTORS.find(
                        (d) => d.type === reservationType,
                    )?.label ?? "",
                ]
            }
            isRequired
            disallowEmptySelection
            variant="bordered"
            color="primary"
            onSelectionChange={(keys) => {
                setHasEdits(true);
                if (keys === "all" || keys.size === 0) {
                    setReservationType(undefined);
                    return;
                } else {
                    const selected = Array.from(keys)[0] as string;
                    console.log("Selected", selected);
                    const key = relevantAccess.find(
                        (d) => d.label === selected,
                    );
                    console.log("Key", key);
                    if (key) setReservationType(key.type);
                }
            }}
        >
            {(descriptor) => (
                <SelectItem key={descriptor.label} textValue={descriptor.label}>
                    {descriptor.label}
                </SelectItem>
            )}
        </Select>
    );
}

export default function MachineReservationModal({
    machine,
    patchMutation,
    isOpen,
    onOpenChange,
}: {
    machine: TMachine;
    patchMutation: UseMutationResult<
        TMachine,
        Error,
        {
            uuid: MachineUUID;
            patch: Partial<TMachine>;
        }
    >;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const [hasEdits, setHasEdits] = useState(false);
    const [reservationType, setReservationType] = useState(
        machine.reservation_type,
    );
    const [reservable, setReservable] = useState(machine.reservable);

    return (
        <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
            <ModalContent>
                <ModalHeader className="pb-0">
                    {machine.reservable
                        ? "Machine Reservation Settings"
                        : "Reservable Change Confirmation"}
                </ModalHeader>
                <ModalBody>
                    {machine.reservable ? (
                        <div className="flex flex-col gap-2">
                            If an machine is reservable, its instances will
                            appear in the checkout kiosk for users to reserve.
                            Any user with all of the required certifications and
                            at least one of the authorized roles will be able to
                            reserve the machine.
                            <div className="flex w-full justify-center gap-12 font-bold p-1">
                                Reservable?
                                <Checkbox
                                    color="success"
                                    size="lg"
                                    isSelected={reservable}
                                    onValueChange={(v) => {
                                        setReservable(v);
                                        setHasEdits(true);
                                    }}
                                />
                            </div>
                            {reservable ? (
                                <AccessSelector
                                    reservationType={reservationType}
                                    setReservationType={setReservationType}
                                    setHasEdits={setHasEdits}
                                />
                            ) : (
                                <div className="text-danger-400">
                                    Are you sure you want to make this machine
                                    non-reservable? The items associated with
                                    each instance of this machine will be
                                    deleted forever.
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <span>
                                Are you sure you want to make this machine
                                reservable? This will automatically generate
                                inventory items for each instance of the
                                machine, which can be checked out by users with
                                all required certifications.
                            </span>
                            <span>
                                To continue, please select the availability
                                level to apply to the instances of this machine.
                            </span>
                            <AccessSelector
                                reservationType={reservationType}
                                setReservationType={setReservationType}
                                setHasEdits={setHasEdits}
                            />
                        </div>
                    )}
                </ModalBody>
                <ModalFooter className="justify-between">
                    <Button color="danger" onPress={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button
                        color="success"
                        isDisabled={
                            !(
                                (machine.reservable && hasEdits) ||
                                (!machine.reservable &&
                                    reservable &&
                                    reservationType)
                            )
                        }
                        onPress={() => {
                            // Machine is not currently reservable
                            if (!machine.reservable) {
                                patchMutation.mutate({
                                    uuid: machine.uuid,
                                    patch: {
                                        reservable: true,
                                        reservation_type: reservationType,
                                    },
                                });
                            } else {
                                patchMutation.mutate({
                                    uuid: machine.uuid,
                                    patch: {
                                        reservable: reservable,
                                        reservation_type: reservationType,
                                    },
                                });
                            }
                        }}
                    >
                        Confirm
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
