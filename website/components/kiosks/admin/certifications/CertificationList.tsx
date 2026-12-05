import {
    TCertificate,
    TCertification,
    TRequiredCertificate,
} from "common/certification";
import { useCallback, useMemo } from "react";
import CertificationTag from "./CertificationTag";
import clsx from "clsx";
import { Tooltip } from "@heroui/react";
import { relativeTimestampToString } from "../../../../utils";

export function CertificationList({
    size,
    certifications,
    list,
    max = 3,
    anchor = false,
    placeholder,
    showOnHover = false,
}: {
    size: "sm" | "md" | "lg" | "xl";
    certifications: TCertification[];
    list: TCertificate[] | TRequiredCertificate[] | null | undefined;
    max?: number;
    anchor?: boolean;
    placeholder?: React.ReactNode;
    showOnHover?: boolean;
}) {
    const filteredCerts = useMemo(
        () =>
            certifications
                .map((cert) => ({
                    ...cert,
                    listItem: list?.find(
                        (item) => item.certification_uuid === cert.uuid,
                    ),
                }))
                .filter(
                    (
                        cert,
                    ): cert is TCertification & {
                        listItem: TCertificate | TRequiredCertificate;
                    } => !!cert.listItem,
                )
                .toSorted((a, b) => {
                    if (
                        "required_level" in a.listItem &&
                        "required_level" in b.listItem
                    ) {
                        return (
                            b.listItem.required_level -
                            a.listItem.required_level
                        );
                    } else if ("required_level" in a.listItem) {
                        return -1;
                    } else if ("required_level" in b.listItem) {
                        return 1;
                    } else {
                        return a.name.localeCompare(b.name);
                    }
                }),
        [certifications, list],
    );

    const placeholderNode =
        typeof placeholder === "string" ? (
            <div className="text-default-400 text-center w-full">
                {placeholder}
            </div>
        ) : (
            placeholder
        );
    
    const initialTimestamp = useMemo(() => Date.now(), []);

    const activeValidTime = useCallback((cert: TCertification & {listItem: TCertificate}) =>
        cert &&
        cert.listItem &&
        cert.listItem.timestamp_expires &&
        relativeTimestampToString(
            cert.listItem.timestamp_expires - initialTimestamp / 1000,
        ).split(", ")[0]
    , [initialTimestamp]);

    const isUserCert = (value: any): value is TCertification & {listItem: TCertificate} =>
        "listItem" in value && "level" in value.listItem;

    const isReqCert = (value: any): value is TCertification & {listItem: TRequiredCertificate} =>
        "listItem" in value && "required_level" in value.listItem;

    const certTag = useCallback((cert: TCertification & {listItem: TCertificate | TRequiredCertificate}) => {
        return (
            <CertificationTag
                key={cert.uuid}
                cert_uuid={cert.uuid}
                certifications={certifications}
                level={isUserCert(cert) ? cert.listItem.level : isReqCert(cert) ? cert.listItem.required_level : undefined}
                anchor={anchor}
                size={size == "sm" || size == "md" ? "sm" : undefined}
            />
        );
    }, []);

    const getCertTag = useCallback((cert: TCertification & {listItem: TCertificate | TRequiredCertificate}) => {
        if (showOnHover && isUserCert(cert)) {
            return (
                <Tooltip
                    content={`Valid for${cert.seconds_valid_for ? " " + activeValidTime(cert) : "ever"}`}
                    className="w-fit p-2"
                    delay={500}
                    closeDelay={150}
                >
                    <div>{certTag(cert)}</div>
                </Tooltip>
            );
        } else {
            return certTag(cert);
        }
    }, [initialTimestamp]);

    if (size === "sm") {
        return (
            <div className="flex flex-row flex-wrap items-center">
                {filteredCerts.slice(0, max).map(getCertTag)}
                {filteredCerts.length > max && (
                    <span className="pl-1 text-medium">
                        +{filteredCerts.length - max}
                    </span>
                )}

                {filteredCerts.length === 0 && placeholderNode}
            </div>
        );
    }

    if (size === "md") {
        return (
            <div className="flex flex-row flex-wrap">
                {filteredCerts?.map(getCertTag)}
                {filteredCerts.length === 0 && placeholderNode}
            </div>
        );
    }

    return (
        <div
            className={
                size === "lg"
                    ? "flex flex-col gap-1 overflow-auto max-w-1/2"
                    : clsx(
                          "rounded-lg bg-default-100 border-2 border-default-200 p-2",
                          "col-span-full flex flex-wrap gap-2 overflow-auto max-h-[30vh]",
                      )
            }
        >
            {filteredCerts?.map(getCertTag)}
            {filteredCerts.length === 0 && placeholderNode}
        </div>
    );
}
