import { TSchedule } from "common/schedule";
import AdminLayout from "../../layouts/AdminLayout";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Spinner, Card, Button, addToast, Input } from "@heroui/react";
import { TUserRole } from "common/user";
import Machine from "../../components/kiosks/admin/machines/Machine";
import { TCertification } from "common/certification";
import { TMachine, MACHINE_EDIT_LEVEL } from "../../../common/machine";
import Area from "../../components/kiosks/admin/areas/Area";
import clsx from "clsx";
import { TArea } from "common/area";
import {
    EyeIcon,
    MagnifyingGlassIcon,
    PencilSquareIcon,
    PlusIcon,
} from "@heroicons/react/24/outline";
import { useMemo, useState } from "react";
import axios from "axios";
import { useRoles } from "../../queries/useRoles";
import Fuse from "fuse.js";

const createEmptyMachine = async () => {
    const machine_obj: TMachine = {
        uuid: crypto.randomUUID(),
        name: "New Machine",
        count: 0,
        instances: [],
        status_logs: [],
        visible_to: null, // Start machines as visible to all
        available_to: [], // Start machines as reservable to none
    };
    return (
        await axios.post<TMachine>("/api/v3/machine/", {
            machine_obj,
        })
    ).data;
};

export default function MachinesKiosk() {
    const { data: areas, isLoading: areasLoading } = useQuery<TArea[]>({
        queryKey: ["area"],
        refetchOnWindowFocus: false,
    });

    const { data: machines, isLoading: machinesLoading } = useQuery<TMachine[]>(
        {
            queryKey: ["machine"],
            refetchOnWindowFocus: false,
        },
    );

    const { data: roles, isLoading: rolesLoading } = useRoles();

    const { data: certifications, isLoading: certificationsLoading } = useQuery<
        TCertification[]
    >({
        queryKey: ["certification"],
        refetchOnWindowFocus: false,
    });

    const [preview, setPreview] = useState(false);
     const [search, setSearch] = useState<string>("");

     const fuse = useMemo(
         () =>
             new Fuse(machines ?? [], {
                 keys: ["name", "description", "documents"],
                 getFn: (machine, path) => {
                     if (path.includes("documents")) {
                         return (machine.documents ?? []).flatMap(
                             (document) => [document.name, document.link],
                         );
                     }
                     if (path.includes("description")) {
                         return machine.description ?? "";
                     }
                     if (path.includes("name")) {
                         return machine.name;
                     }
                     return "";
                 },
                 threshold: 0.3,
                 distance: Infinity,
             }),
         [machines],
     );

     const filteredMachines = useMemo(
         () =>
             search
                 ? fuse.search(search).map((result) => result.item)
                 : (machines ?? []),
         [machines, fuse, search],
     );

    const queryClient = useQueryClient();
    const createMutation = useMutation({
        mutationFn: createEmptyMachine,
        onSuccess: (obj: TMachine) => {
            queryClient.setQueryData(["machine", obj.uuid], obj);
            queryClient.setQueryData(["machine"], (old: TMachine[]) => {
                return [...old, obj];
            });
            addToast({
                title: `Successfully created machine`,
                color: "success",
            });
        },
        onError: (error) => {
            addToast({
                title: `Error: ${error.message}`,
                color: "danger",
            });
        },
    });

    if (
        machines === undefined ||
        roles === undefined ||
        certifications === undefined ||
        machinesLoading ||
        rolesLoading ||
        certificationsLoading
    ) {
        return (
            <div className="w-full h-screen flex justify-center py-auto">
                <Spinner />
            </div>
        );
    }

    return (
        <AdminLayout pageHref="/admin/machines">
            <div className="h-full overflow-auto flex flex-col gap-3">
                <div
                    className={clsx(
                        "bg-default-100 p-3 rounded-lg",
                        "flex gap-4 items-center",
                    )}
                >
                    <div className="sm:flex-1 mr-auto block">
                        <Input
                            isClearable
                            className="w-full"
                            placeholder="Search..."
                            variant="bordered"
                            startContent={
                                <MagnifyingGlassIcon className="size-6" />
                            }
                            value={search}
                            onClear={() => setSearch("")}
                            onValueChange={setSearch}
                            classNames={{
                                input: "placeholder:text-foreground-200",
                            }}
                        />
                    </div>
                    <span
                        className={clsx(
                            "flex justify-center sm:flex-1",
                            "text-xl text-default-700 font-bold",
                            "-order-1 sm:order-none whitespace-nowrap",
                        )}
                    >
                        Machine Editor
                    </span>
                    <div className="flex-1 ml-auto flex gap-3 items-center justify-end">
                        <span className="text-default-700 font-semibold hidden sm:block">
                            {preview ? "Preview Mode" : "Edit Mode"}
                        </span>
                        <Button
                            isIconOnly
                            color="primary"
                            variant="bordered"
                            onPress={() => setPreview(!preview)}
                        >
                            {preview ? (
                                <EyeIcon className="size-6" />
                            ) : (
                                <PencilSquareIcon className="size-6" />
                            )}
                        </Button>
                    </div>
                </div>
                <div
                    className={clsx(
                        "w-full min-h-fit overflow-auto",
                        "gap-4 grid grid-cols-1",
                        "md:grid-cols-2 3xl:grid-cols-3",
                    )}
                >
                    {filteredMachines.map((machine) => (
                        <Machine
                            key={machine.uuid}
                            machine={machine}
                            certifications={certifications}
                            roles={roles}
                            editable={
                                preview
                                    ? MACHINE_EDIT_LEVEL.STATIC
                                    : MACHINE_EDIT_LEVEL.FULL
                            }
                        />
                    ))}
                    <Button
                        className={clsx(
                            "w-full h-full min-h-fit p-2",
                            machines.length % 2 === 0 && "col-span-full",
                        )}
                        color="default"
                        variant="bordered"
                        onPress={() => createMutation.mutate()}
                        disableRipple
                    >
                        <PlusIcon className="size-6" />
                    </Button>
                </div>
            </div>
        </AdminLayout>
    );
}
