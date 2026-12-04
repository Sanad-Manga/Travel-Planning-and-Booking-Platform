import { ApiProperty } from '@nestjs/swagger';
import { BaggagePolicyResponseDto } from './baggage-policy.dto';
import { AirlineCancellationTierDto } from './cancellation-policy.dto';

/** GET /api/airlines/:id/policies: what is stored now, so the moderator edits it instead of overwriting it blind. */
export class AirlinePoliciesResponseDto {
  @ApiProperty({ type: BaggagePolicyResponseDto, nullable: true, description: 'null while no baggage policy was ever saved' })
  baggagePolicy: BaggagePolicyResponseDto | null;

  @ApiProperty({ type: [AirlineCancellationTierDto], description: 'Largest threshold first; [] = no refunds' })
  cancellationTiers: AirlineCancellationTierDto[];
}
