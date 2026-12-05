import { API_SCOPE, UUID } from "common/global";
import {
    getWorkshops,
    getWorkshop,
    createWorkshop,
    deleteWorkshop,
    updateWorkshop,
    rsvpToWorkshop,
    cancelRSVPToWorkshop,
    signInToWorkshop,
    getPublicWorkshops,
    getWorkshopsVisibleToUser,
    patchWorkshop,
} from "controllers/workshop.controller";
import {
    verifyRequest,
    verifyCompoundRequest,
    verifySchema,
} from "controllers/verify.controller";
import { Request, Response, Router } from "express";
import { StatusCodes } from "http-status-codes";
import {
    ErrorResponse,
    UNAUTHORIZED_ERROR,
    FORBIDDEN_ERROR,
    VerifyRequestHeader,
    SuccessfulResponse,
} from "common/verify";
import { TPublicWorkshopData, TWorkshop } from "common/workshop";
import { WorkshopSchema, WorkshopSchemaOptional } from "models/workshop.model";
import {
    removeResourcesFromFile,
    deleteFileOnServer,
    deleteFile,
} from "../controllers/file.controller";

// --- Request and Response Types ---
type WorkshopRequest = Request<{}, {}, { workshop_obj: TWorkshop }>;
type RSVPRequest = Request<{
    workshop_uuid: string;
}>;
type WorkshopResponse = Response<TWorkshop | ErrorResponse>;
type WorkshopsResponse = Response<TWorkshop[] | ErrorResponse>;

const router = Router();

// --- Workshop Routes ---

/**
 * Get all public workshops. This route allows for an optional
 * `requesting_uuid` header to find all workshops that this user is
 * authorized to see. If the user is an admin or has the
 * {@link API_SCOPE.GET_ALL_CERTIFICATIONS} scope, all workshops
 * are returned.
 */
router.get(
    "/public",
    async (req: Request, res: Response<TPublicWorkshopData[]>) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;

        req.log.debug({
            msg: `Getting public workshops visible to user ${requesting_uuid}.`,
            requesting_uuid: requesting_uuid,
        });

        const workshops = await getWorkshopsVisibleToUser(requesting_uuid);
        if (!workshops) {
            req.log.warn(`No workshops visible to user ${requesting_uuid}.`);
        } else {
            req.log.debug(
                `Returned workshops visible to user ${requesting_uuid}.`,
            );
        }
        res.status(StatusCodes.OK).json(workshops);
    },
);

/**
 * Get a specific workshop. This is a protected route, and a `requesting_uuid`
 * header is required to call it. The user must have the
 * {@link API_SCOPE.GET_ALL_WORKSHOPS} or {@link API_SCOPE.GET_WORKSHOP} scope.
 * Alternatively, if the user is an instructor for the workshop, they can also
 * access the workshop information. If the user is not authorized, a 403 error
 * will be returned. If the workshop is not found, a 404 error will be returned.
 * If the user is authorized, the workshop information will be returned.
 */
router.get(
    "/:UUID",
    async (req: Request<{ UUID: string }>, res: WorkshopResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_uuid = req.params.UUID;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while getting a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Getting a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // Get the workshop object to determine if the user is an instructor
        const workshop = await getWorkshop(workshop_uuid);

        // If the workshop is not found, log an error and return a 404 error
        if (!workshop) {
            req.log.warn(`Workshop not found by uuid ${workshop}`);
            res.status(StatusCodes.NOT_FOUND).json({
                error: `No workshop found with uuid \`${workshop}\`.`,
            });
            return;
        }

        // The request is authorized if the user can get all workshops,
        // get a specific workshop, or is an instructor for the workshop
        // they are trying to access
        if (
            (await verifyRequest(
                requesting_uuid,
                API_SCOPE.GET_ALL_WORKSHOPS,
                API_SCOPE.GET_WORKSHOP,
            )) ||
            workshop.instructors.includes(requesting_uuid)
        ) {
            req.log.debug("Returned workshop.");
            res.status(StatusCodes.OK).json(workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to get a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Get all workshops. This is a protected route, and a `requesting_uuid` header
 * is required to call it. The user must have the
 * {@link API_SCOPE.GET_ALL_WORKSHOPS} scope.
 */
router.get("/", async (req: WorkshopRequest, res: WorkshopsResponse) => {
    const headers = req.headers as VerifyRequestHeader;
    const requesting_uuid: string = req.user?.uuid as string;

    // If no requesting user uuid is provided, the call is not authorized
    if (!requesting_uuid) {
        req.log.warn(
            "No requesting_uuid was provided while getting all workshops",
        );
        res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
        return;
    }

    req.log.debug({
        msg: "Getting all workshops",
        requesting_uuid: requesting_uuid,
    });

    // If the user is authorized, get all workshop information
    if (await verifyRequest(requesting_uuid, API_SCOPE.GET_ALL_WORKSHOPS)) {
        const workshops = await getWorkshops();
        // If no workshops are found, log an error, but still return
        // the empty array
        if (!workshops) {
            req.log.error("No workshops found in the database.");
        } else {
            req.log.debug("Returned all workshops");
        }
        res.status(StatusCodes.OK).json(workshops);
    } else {
        req.log.warn({
            msg: "Forbidden user attempted to get all workshops",
            requesting_uuid: requesting_uuid,
        });
        // If the user is not authorized, provide a status error
        res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
    }
});

/**
 * Creates a new workshop. This is a protected route, and a 'requesting_uuid'
 * header is required to call it. The user must have the
 * {@link API_SCOPE.CREATE_WORKSHOP} scope.
 */
router.post(
    "/",
    verifySchema(WorkshopSchema, "workshop_obj"),
    async (req: WorkshopRequest, res: WorkshopResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_obj = req.body.workshop_obj;
        const workshop_uuid = workshop_obj.uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while creating a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Creating a workshop.`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, create a workshop
        if (await verifyRequest(requesting_uuid, API_SCOPE.CREATE_WORKSHOP)) {
            const workshop = await createWorkshop(workshop_obj);
            if (!workshop) {
                req.log.warn(
                    `An attempt was made to create a workshop with uuid ` +
                        `${workshop_uuid}, but a workshop with that uuid already exists`,
                );
                res.status(StatusCodes.CONFLICT).json({
                    error: `A workshop with uuid \`${workshop_uuid}\` already exists.`,
                });
                return;
            }
            req.log.debug(`Created workshop with uuid ${workshop_uuid}`);
            res.status(StatusCodes.CREATED).json(workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to create a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Update a specific workshop. This route will not create a new workshop if the
 * UUID does not exist. Instead, it will return a 404 error.
 * This is a protected route, and a `requesting_uuid`
 * header is required to call it. The user must have the
 * {@link API_SCOPE.UPDATE_WORKSHOP} scope.
 */
router.put(
    "/",
    verifySchema(WorkshopSchema, "workshop_obj"),
    async (req: WorkshopRequest, res: WorkshopResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_obj = req.body.workshop_obj;
        const workshop_uuid = workshop_obj.uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while updating a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Updating a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a workshop's information
        if (await verifyRequest(requesting_uuid, API_SCOPE.UPDATE_WORKSHOP)) {
            const workshop = await updateWorkshop(workshop_obj);
            if (!workshop) {
                req.log.warn(`Workshop ${workshop_uuid} failed to update`);
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Workshop \`${workshop_uuid}\` failed to update.`,
                });
                return;
            }
            req.log.debug("Returned updated workshop.");
            res.status(StatusCodes.OK).json(workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to update a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Deletes a workshop. This is a protected route, and a 'requesting_uuid'
 * header is required to call it. The user must have the
 * {@link API_SCOPE.DELETE_WORKSHOP} scope.
 */
router.delete(
    "/:UUID",
    async (req: Request<{ UUID: string }>, res: SuccessfulResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_uuid = req.params.UUID;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while deleting a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Deleting a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, delete a workshop object
        if (
            await verifyCompoundRequest(requesting_uuid, [
                API_SCOPE.DELETE_WORKSHOP,
                API_SCOPE.DELETE_FILE,
            ])
        ) {
            const workshop = await deleteWorkshop(workshop_uuid);
            if (!workshop) {
                req.log.warn(`Failed to delete workshop ${workshop_uuid}`);
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Failed to delete workshop \`${workshop_uuid}\`.`,
                });
                return;
            }
            // Delete all associated files
            const errors: string[] = [];
            if (workshop.images?.length) {
                for (const image of workshop.images) {
                    await removeResourcesFromFile(image, [workshop.uuid], false)
                        .then((updated_file) => {
                            // If updated file is null, it couldn't be found
                            if (!updated_file) {
                                req.log.warn(
                                    `File with uuid ${image} not found, failed to delete`,
                                );
                                errors.push(
                                    `File with uuid \`${image}\` not found, failed to remove workshop.`,
                                );
                            } else if (
                                updated_file.resource_uuid.length === 0
                            ) {
                                deleteFileOnServer(updated_file.path, req, res)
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
                                                    msg: `Error deleting file with uuid ${image}`,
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
                                    "Removed workshop from file successfully.",
                                );
                            }
                        })
                        .catch((err: Error) => {
                            req.log.error({
                                msg: `Error removing workshop with ${workshop.uuid} from file with uuid ${image}`,
                                err: err,
                            });
                            errors.push(
                                `Error removing workshop with ${workshop.uuid} from file with uuid ${image}: ${err.message}`,
                            );
                        });
                }
            }
            if (errors.length > 0) {
                req.log.debug({
                    msg: `Workshop deletion error for ${workshop.uuid}`,
                    err: errors.join("\n"),
                    workshop,
                });
                res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
                    error: errors.join("\n"),
                });
            } else {
                req.log.debug({
                    msg: `Deleted workshop ${workshop_uuid}`,
                    deleted_workshop: workshop,
                });
                res.status(StatusCodes.NO_CONTENT).json({});
            }
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to delete a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * SELF rsvpToWorkshop. This is a protected route and a `requesting_uuid` header
 * is required to call it. The user must have the
 * {@link API_SCOPE.RSVP_WORKSHOPS} scope.
 */
router.patch(
    "/:workshop_uuid/rsvp",
    async (req: RSVPRequest, res: WorkshopResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_uuid = req.params.workshop_uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while checking in a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `RSVPing to a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a workshop's information
        if (await verifyRequest(requesting_uuid, API_SCOPE.RSVP_WORKSHOP)) {
            const updated_workshop = await rsvpToWorkshop(
                workshop_uuid,
                requesting_uuid,
                req.log,
                res,
            );
            if (!updated_workshop) {
                return;
            }
            req.log.debug("RSVP'd successfully.");
            res.status(StatusCodes.OK).json(updated_workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to rsvp to a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * SELF cancelRSVPToWorkshop. This is a protected route and a `requesting_uuid` header
 * is required to call it. The user must have the
 * {@link API_SCOPE.RSVP_WORKSHOPS} scope.
 */
router.patch(
    "/:workshop_uuid/cancel_rsvp",
    async (req: RSVPRequest, res: WorkshopResponse) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_uuid = req.params.workshop_uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while cancelling a workshop RSVP.",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Cancelling RSVP to a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a workshop's information
        if (await verifyRequest(requesting_uuid, API_SCOPE.RSVP_WORKSHOP)) {
            const updated_workshop = await cancelRSVPToWorkshop(
                workshop_uuid,
                requesting_uuid,
                req.log,
            );
            if (!updated_workshop) {
                req.log.warn(
                    `Workshop with uuid ${workshop_uuid} not found, failed to cancel RSVP`,
                );
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Workshop with uuid \`${workshop_uuid}\` not found.`,
                });
                return;
            }
            req.log.debug("Canceled RSVP successfully.");
            res.status(StatusCodes.OK).json(updated_workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to cancel an rsvp to a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * signInToWorkshop. This is a protected route and a `requesting_uuid` header
 * is required to call it. The user must have the
 * {@link API_SCOPE.SIGN_IN_WORKSHOP} scope.
 */
router.patch(
    "/:workshop_uuid/sign_in/:user_uuid",
    async (
        req: Request<{ workshop_uuid: string; user_uuid: string }>,
        res: SuccessfulResponse,
    ) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid: string = req.user?.uuid as string;
        const workshop_uuid = req.params.workshop_uuid;
        const user_uuid = req.params.user_uuid;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                "No requesting_uuid was provided while signing into a workshop",
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Signing into a workshop by uuid ${workshop_uuid}`,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, update a workshop's information
        if (await verifyRequest(requesting_uuid, API_SCOPE.SIGN_IN_WORKSHOP)) {
            const rsvp_out = await signInToWorkshop(workshop_uuid, user_uuid);
            if (rsvp_out === undefined) {
                req.log.warn(
                    `Workshop with uuid ${workshop_uuid} not found, failed to sign in`,
                );
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Workshop with uuid \`${workshop_uuid}\` not found.`,
                });
                return;
            } else if (rsvp_out === false) {
                req.log.warn(
                    `User with uuid ${user_uuid} already signed in, failed to sign in`,
                );
                res.status(StatusCodes.IM_A_TEAPOT).json({
                    // hi person with better knowledge of http codes, please inform what code this would be (req failed because user already signed in)
                    error: `User already signed in.`,
                });
                return;
            }
            req.log.debug("Signed in successfully!");
            res.status(StatusCodes.OK).json(rsvp_out);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to sign into a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

/**
 * Updates a workshop with partial information
 */
router.patch(
    "/:UUID",
    verifySchema(WorkshopSchemaOptional, "partial_workshop_obj"),
    async (
        req: Request<
            { UUID: string },
            {},
            { partial_workshop_obj: Partial<TWorkshop> }
        >,
        res: WorkshopResponse,
    ) => {
        const headers = req.headers as VerifyRequestHeader;
        const requesting_uuid = req.user?.uuid as string;
        const workshop_uuid = req.params.UUID;
        const partial_workshop = req.body.partial_workshop_obj;

        // If no requesting user uuid is provided, the call is not authorized
        if (!requesting_uuid) {
            req.log.warn(
                `No requesting_uuid was provided while patching workshop ${workshop_uuid}`,
            );
            res.status(StatusCodes.UNAUTHORIZED).json(UNAUTHORIZED_ERROR);
            return;
        }

        req.log.debug({
            msg: `Patching workshop with uuid ${workshop_uuid}`,
            partial_workshop_obj: partial_workshop,
            requesting_uuid: requesting_uuid,
        });

        // If the user is authorized, delete a workshop object
        if (await verifyRequest(requesting_uuid, API_SCOPE.UPDATE_WORKSHOP)) {
            const workshop = await patchWorkshop(
                workshop_uuid,
                partial_workshop,
            );
            if (!workshop) {
                req.log.warn(
                    `Workshop with uuid ${workshop_uuid} could not be ` +
                        `patched because it was not found.`,
                );
                res.status(StatusCodes.NOT_FOUND).json({
                    error: `Workshop with uuid ${workshop_uuid} could not be found`,
                });
                return;
            }
            req.log.debug(`Patched workshop ${workshop_uuid}`);
            res.status(StatusCodes.OK).json(workshop);
        } else {
            req.log.warn({
                msg: "Forbidden user attempted to patch a workshop",
                requesting_uuid: requesting_uuid,
            });
            // If the user is not authorized, provide a status error
            res.status(StatusCodes.FORBIDDEN).json(FORBIDDEN_ERROR);
        }
    },
);

export default router;
