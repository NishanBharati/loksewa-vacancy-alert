"""Free-tier quota estimation and early-warning helper (Spark + GitHub Actions)."""

from __future__ import annotations

from dataclasses import dataclass

SPARK_DAILY_READ_LIMIT = 50_000
SPARK_DAILY_WRITE_LIMIT = 20_000
SPARK_DAILY_HOSTING_MB_LIMIT = 360.0
PRIVATE_REPO_MONTHLY_ACTIONS_MINUTES = 2_000.0
WARNING_RATIO = 0.75


@dataclass(frozen=True)
class QuotaAssessment:
    """Projected daily/monthly free-tier utilization and early warnings."""

    projected_daily_reads: int
    projected_daily_writes: int
    projected_daily_hosting_mb: float
    projected_monthly_actions_minutes: float
    repo_is_public: bool
    warnings: tuple[str, ...]


def assess_free_tier_usage(
    *,
    daily_visitors: int,
    reads_per_visitor: int,
    daily_crawler_reads: int,
    daily_crawler_writes: int,
    avg_page_payload_kb: float = 240.0,
    federal_runs_per_day: int = 48,
    federal_minutes_per_run: float = 1.5,
    provincial_runs_per_day: int = 24,
    provincial_minutes_per_run: float = 2.5,
    repo_is_public: bool = True,
) -> QuotaAssessment:
    """Compute projected usage and warn whenever usage reaches >= 75% of any free limit."""
    total_reads = (daily_visitors * reads_per_visitor) + daily_crawler_reads
    total_writes = daily_crawler_writes
    hosting_mb = round((daily_visitors * avg_page_payload_kb) / 1024.0, 2)
    monthly_actions_mins = round(
        30.0
        * (
            (federal_runs_per_day * federal_minutes_per_run)
            + (provincial_runs_per_day * provincial_minutes_per_run)
            + 2.0
        ),
        1,
    )

    warnings: list[str] = []
    if total_reads >= int(SPARK_DAILY_READ_LIMIT * WARNING_RATIO):
        warnings.append(
            f"Projected daily Firestore reads ({total_reads}) >= 75% of Spark limit ({SPARK_DAILY_READ_LIMIT})."
        )
    if total_writes >= int(SPARK_DAILY_WRITE_LIMIT * WARNING_RATIO):
        warnings.append(
            f"Projected daily Firestore writes ({total_writes}) >= 75% of Spark limit ({SPARK_DAILY_WRITE_LIMIT})."
        )
    if hosting_mb >= SPARK_DAILY_HOSTING_MB_LIMIT * WARNING_RATIO:
        warnings.append(
            f"Projected daily Firebase Hosting transfer ({hosting_mb} MB) >= 75% of Spark limit ({SPARK_DAILY_HOSTING_MB_LIMIT} MB)."
        )
    if not repo_is_public and monthly_actions_mins >= PRIVATE_REPO_MONTHLY_ACTIONS_MINUTES * WARNING_RATIO:
        warnings.append(
            f"Projected GitHub Actions minutes ({monthly_actions_mins}/mo) >= 75% of private-repo limit ({PRIVATE_REPO_MONTHLY_ACTIONS_MINUTES}). Use a public repo or reduce cron frequency."
        )

    return QuotaAssessment(
        projected_daily_reads=total_reads,
        projected_daily_writes=total_writes,
        projected_daily_hosting_mb=hosting_mb,
        projected_monthly_actions_minutes=monthly_actions_mins,
        repo_is_public=repo_is_public,
        warnings=tuple(warnings),
    )
