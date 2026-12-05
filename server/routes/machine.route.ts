import { API_SCOPE } from "common/global";
import { TMachine, TMachineInstance, TPublicMachineData } from "common/machine";
import {
    ErrorResponse,
    FORBIDDEN_ERROR,
    SuccessfulResponse,
    UNAUTHORIZED_ERROR,
    VerifyRequestHeader,
} from "common/verify";
import {
    createMachine,
    deleteMachine,
    getMachine,
    getMachines,
    getMachinesVisibleToUser,
    updateMachine,
    setMachineInstances,
    patchMachine,
} from "controllers/machine.controller";
import {
    verifyRequest,
    verifyCompoundRequest,
    verifySchema,
} from "controllers/verify.controller";
import { Request, Response, Router } from "express";
import { StatusCodes } from "http-status-codes";
import { MachineSchema, MachineSchemaOptional } from "models/machine.model";
import {
    removeResourcesFromFile,
    deleteFileOnServer,
    deleteFile,
} from "../controllers/file.controller";

// --- Request and Response Types ---
type MachineRequest = Request<{}, {}, { machine_obj: TMachine }>;
type MachineResponse = Response<TMachine | ErrorResponse>;
type MachinesResponse = Response<TMachine[] | ErrorResponse>;

type MachineInstanceStatusRequest = Request<
    { machine_uuid: string },
    {},
    { instances: TMachineInstance[] }
>;

const router = Router();

// --- Machine Routes ---

/**
 * Get all public machines. This route allows for an optional
 * `requesting_uuid` header to find all machines that this user is
 * authorized to see. If the user is an admin or has the
 * {@link API_SCOPE.GET_ALL_CERTIFICATIONS} scope, all machines
 * are returned.
 */
router.get(
    "/public",
    async (req: Request, res: Response<TPublicMachineData[]>) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;

        req.log.debug({
            msg: `Getting machines visible to user ${requesting_uuid}.`,
            requesting_uuid: requesting_uuid,
        });

        const machines = await getMachinesVisibleToUser(requesting_uuid);
        if (!machines) {
            req.log.warn(`No machines visible to user ${requesting_uuid}.`);
        } else {
            req.log.debug(
                `Returned machines visible to user ${requesting_uuid}.`,
            );
        }
        res.status(StatusCodes.OK).json(machines);
    },
);

/**
 * Get a specific machine by UUID. This is a protected route, and a
 * `requesting_uuid` header is required to call it. The user must have the
 * {@link API_SCOPE.GET_ALL_MACHINES} scope or the {@link API_SCOPE.GET_MACHINE}
 * scope.
 */
router.get(
    "/:UUID",
    async (req: Request<{ UUID: string }>, res: MachineResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while getting all machines",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        const machine_uuid = req.params.UUID;

        req.log.debug({
            msg: `Getting machine by uuid ${machine_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // The user must be authorized to get all machines or get a specific machine
        if (
            await verifyRequest(
                requesting_uuid,
                API_SCOPE.GET_ALL_MACHINES,
                API_SCOPE.GET_MACHINE,
            )
        ) {
            // If the user is authorized, get the machine information
            const machine = await getMachine(machine_uuid);
            if (!machine) {
                req.log.warn(`Machine not found by uuid ${machine}`);
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `No machine found with uuid \`${machine}\`.`,
                });
                return;
            }
            req.log.debug("Returned machine.");
            res.status(StatusCodes.OK).json(machine);
        } else {
            // If the user is not authorized, provide a status error
            req.log.warn({
                msg: `Forbidden user attempted to get a machine by uuid ${machine_uuid}`,
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Get all machines. This is a protected route, and a `requesting_uuid` header
 * is required to call it. The user must have the
 * {@link API_SCOPE.GET_ALL_MACHINES} scope.
 */
router.get("/", async (req: MachineRequest, res: MachinesResponse) => {
    const headers = req.headers as VerifyRequestHeader;
    const requesting_uuid: string = req.user?.uuid as string;

    // If no requesting user uuid is provided, the call is not authorized
    if (!requesting_uuid) {
        req.log.warn(
            "No requesting_uuid was provided while getting all machines",
        );
        res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
        return;
    }

    req.log.debug({
        msg: "Getting all machines",
        requesting_uuid: requesting_uuid,
    });

    // If the user is authorized, get all machine information
    if (await verifyRequest(requesting_uuid, API_SCOPE.GET_ALL_MACHINES)) {
        const machines = await getMachines();
        // If no machines are found, log an error, but still return
        // the empty array
        if (!machines) {
            req.log.error("No machines found in the database.");
        } else {
            req.log.debug("Returned all machines");
        }
        res.status(StatusCodes.OK).json(machines);
    } else {
        req.log.warn({
            msg: "Forbidden user attempted to get all machines",
            requesting_uuid: requesting_uuid,
        });
        // If the user is not authorized, provide a status error
        res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
    }
});

/**
 * Creates a new machine. This is a protected route, and a 'requesting_uuid'
 * header is required to call it. The user must have the
 * {@link API_SCOPE.CREATE_MACHINE} scope.
 */
router.post(
    "/",
    verifySchema(MachineSchema, "machine_obj"),
    async (req: MachineRequest, res: MachineResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const machine_obj = req.body.machine_obj;
        const machine_uuid = machine_obj.uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while creating a machine",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Creating a machine.`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, create a machine
        if (await verifyRequest(requesting_uuid, API_SCOPE.CREATE_MACHINE)) {
            const machine = await createMachine(machine_obj);
            if (!machine) {
                req.log.warn(
                    `An attempt was made to create a machine with uuid ` +
                        `${machine_uuid}, but a machine with that uuid already exists`,
                );
                res.status(StatusCodes.CONFLICT).json({
                    error: `A machine with uuid \`${machine_uuid}\` already exists.`,
                });
                return;
            }
            req.log.debug(`Created machine with uuid ${machine_uuid}`);
            res.status(StatusCodes.CREATED).json(machine);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to create a machine",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Update a specific machine. This route will not create a new machine if the
 * UUID does not exist. Instead, it will return a 404 error.
 * This is a protected route, and a `requesting_uuid`
 * header is required to call it. The user must have the
 * {@link API_SCOPE.UPDATE_MACHINE} scope.
 */
router.put(
    "/",
    verifySchema(MachineSchema, "machine_obj"),
    async (req: MachineRequest, res: MachineResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const machine_obj = req.body.machine_obj;
        const machine_uuid = machine_obj.uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while updating a machine",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Updating a machine by uuid ${machine_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a machine's information
        if (await verifyRequest(requesting_uuid, API_SCOPE.UPDATE_MACHINE)) {
            const machine = await updateMachine(machine_obj);
            if (!machine) {
                req.log.warn(`Machine ${machine_uuid} failed to update`);
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Machine \`${machine_uuid}\` failed to update.`,
                });
                return;
            }
            req.log.debug("Returned updated machine.");
            res.status(StatusCodes.OK).json(machine);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to update a machine",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Updates the machine with partial machine
 */
router.patch(
    "/:UUID",
    verifySchema(MachineSchemaOptional, "partial_machine_obj"),
    async (
        req: Request<
            { UUID: string },
            {},
            { partial_machine_obj: Partial<TMachine> }
        >,
        res: MachineResponse,
    ) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid = req.user?.uuid as string;
        const machine_uuid = req.params.UUID;
        const partial_machine = req.body.partial_machine_obj;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                `No requesting_uuid was provided while updating ${machine_uuid}`,
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Patching machine with uuid ${machine_uuid}`,
            partial_machine_obj: partial_machine,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a machine object
        if (await verifyRequest(requesting_uuid, API_SCOPE.UPDATE_MACHINE)) {
            const machine = await patchMachine(machine_uuid, partial_machine);

            if (!machine) {
                req.log.warn(
                    `Machine with uuid ${machine_uuid} could not be ` +
                        `patched because it was not found.`,
                );
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Machine with uuid ${machine_uuid} could not be found`,
                });
                return;
            }
            req.log.debug(`Patched machine ${machine_uuid}`);
            res.status(StatusCodes.OK).json(machine);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to patch a machine",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Deletes a machine. This is a protected route, and a 'requesting_uuid'
 * header is required to call it. The user must have the
 * {@link API_SCOPE.DELETE_MACHINE} scope.
 */
router.delete(
    "/:UUID",
    async (req: Request<{ UUID: string }>, res: SuccessfulResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const machine_uuid = req.params.UUID;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while deleting a machine",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Deleting a machine by uuid ${machine_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, delete a machine object
        if (
            await verifyCompoundRequest(requesting_uuid, [
                API_SCOPE.DELETE_MACHINE,
                API_SCOPE.DELETE_FILE,
            ])
        ) {
            const machine = await deleteMachine(machine_uuid);
            if (!machine) {
                req.log.warn(`Failed to delete machine ${machine_uuid}`);
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Failed to delete machine \`${machine_uuid}\`.`,
                });
                return;
            }

            // Delete all associated files
            const errors: string[] = [];
            if (machine.images?.length) {
                for (const image of machine.images) {
                    await removeResourcesFromFile(image, [machine.uuid], false)
                        .then((updated_file) => {
                            // If updated file is null, it couldn't be found
                            if (!updated_file) {
                                req.log.warn(
                                    `File with uuid ${image} not found, failed to remove machine`,
                                );
                                errors.push(
                                    `File with uuid \`${image}\` not found, failed to remove machine.`,
                                );
                            } else if (
                                updated_file.resource_uuid.length === 0
                            ) {
                                deleteFileOnServer(updated_file.path, req)
                                    .then((error_message) => {
                                        deleteFile(image)
                                            .then((deleted_file) => {
                                                if (!deleted_file) {
                                                    req.log.warn(
                                                        `File with uuid ${image} not found, failed to delete`,
                                                    );
                                                    errors.push(
                                                        `File with uuid \`${image}\` not found, failed to delete.`,
                                                    );
                                                } else if (
                                                    error_message ===
                                                    "Successfully deleted file"
                                                ) {
                                                    req.log.debug(
                                                        `Deleted file ${image} successfully.`,
                                                    );
                                                } else {
                                                    req.log.error(
                                                        `Error deleting file ${image}: ${error_message}`,
                                                    );
                                                    errors.push(
                                                        `Error deleting file ${image}: ${error_message}`,
                                                    );
                                                }
                                            })
                                            .catch((err: Error) => {
                                                req.log.error({
                                                    msg: `Error deleting file obj ${image}`,
                                                    err: err,
                                                });
                                                errors.push(
                                                    `Error deleting file obj ${image}: ${err.message}`,
                                                );
                                            });
                                    })
                                    .catch((err: Error) => {
                                        req.log.error({
                                            msg: `Error deleting file on server ${updated_file.path}`,
                                            err: err,
                                        });
                                        errors.push(
                                            `Error deleting file on server ${updated_file.path}: ${err.message}`,
                                        );
                                    });
                            } else {
                                req.log.debug(
                                    "Removed machine from file successfully.",
                                );
                            }
                        })
                        .catch((err: Error) => {
                            req.log.error({
                                msg: `Error removing machine with ${machine.uuid} from file with uuid ${image}`,
                                err: err,
                            });
                            errors.push(
                                `Error removing machine with ${machine.uuid} from file with uuid ${image}: ${err.message}`,
                            );
                        });
                }
            }
            if (errors.length > 0) {
                req.log.debug({
                    msg: `Machine deletion error for ${machine_uuid}`,
                    err: errors.join("\n"),
                    machine,
                });
                res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
                    error: errors.join("\n"),
                });
            } else {
                req.log.debug({
                    msg: `Deleted machine ${machine_uuid}`,
                    deleted_machine: machine,
                });
                res.status(StatusCodes.NO_CONTENT).json({});
            }
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to delete a machine",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Set the list of instances for a machine type. This is a protected route
 * and a `requesting_uuid` header is required to call it. The user must have the
 * {@link API_SCOPE.UPDATE_MACHINE_INSTANCES} scope, or be able to update any
 * machine.
 */
router.patch(
    "/:machine_uuid/instances/",
    async (req: MachineInstanceStatusRequest, res: MachineResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const machine_uuid = req.params.machine_uuid;
        const instances = req.body.instances;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while setting machine instances",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Setting instances of machine with uuid ${machine_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update the machine's instances
        if (
            await verifyRequest(
                requesting_uuid,
                API_SCOPE.UPDATE_MACHINE,
                API_SCOPE.UPDATE_MACHINE_INSTANCES,
            )
        ) {
            const updated_machine = await setMachineInstances(
                machine_uuid,
                instances,
            );
            if (!updated_machine) {
                req.log.warn(
                    `Machine with uuid ${machine_uuid} not found, failed to set instances`,
                );
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Machine with uuid \`${machine_uuid}\` not found.`,
                });
                return;
            }
            req.log.debug("Set machine instances successfully.");
            res.status(StatusCodes.OK).json(updated_machine);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to set machine instances",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

export default router;
