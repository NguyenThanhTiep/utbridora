package vn.utbridora.auth.modules.internship.domain;
import java.time.*;
import java.util.*;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;
class HrPreparationRulesTest {
    private List<UUID> ids(int count){return IntStream.range(1,count+1).mapToObj(i->new UUID(0,i)).toList();}
    @Test void twentyStudentsFourEqualGroupsExactlyOnce(){var result=HrPreparationRules.partition(ids(20),4);assertEquals(List.of(5,5,5,5),result.stream().map(List::size).toList());assertEquals(ids(20),result.stream().flatMap(List::stream).toList());}
    @Test void remainderBalancedWithoutEmptyGroup(){var result=HrPreparationRules.partition(ids(22),4);assertEquals(List.of(6,6,5,5),result.stream().map(List::size).toList());assertEquals(22,new HashSet<>(result.stream().flatMap(List::stream).toList()).size());}
    @Test void oneStudent(){assertEquals(List.of(ids(1)),HrPreparationRules.partition(ids(1),1));}
    @ParameterizedTest @ValueSource(ints={-1,0,21,1001}) void invalidCount(int count){assertThrows(IllegalArgumentException.class,()->HrPreparationRules.partition(ids(20),count));}
    @Test void emptyRejected(){assertThrows(IllegalArgumentException.class,()->HrPreparationRules.partition(List.of(),1));}
    @Test void duplicateRejected(){assertThrows(IllegalArgumentException.class,()->HrPreparationRules.partition(List.of(ids(1).getFirst(),ids(1).getFirst()),1));}
    @Test void stableIndependentOfSelectionOrder(){var reverse=new ArrayList<>(ids(67));Collections.reverse(reverse);assertEquals(HrPreparationRules.partition(ids(67),8),HrPreparationRules.partition(reverse,8));}
    @Test void fourMentorsFourGroups(){var pool=IntStream.range(0,4).mapToObj(i->new HrPreparationRules.Load("M"+i,0,0)).toList();assertEquals(List.of("M0","M1","M2","M3"),HrPreparationRules.mentors(pool,4));}
    @Test void threeMentorsFourGroupsCanRepeat(){assertEquals(List.of("A","B","C","A"),HrPreparationRules.mentors(List.of(new HrPreparationRules.Load("A",1,0),new HrPreparationRules.Load("B",1,0),new HrPreparationRules.Load("C",1,0)),4));}
    @Test void existingLoadAndPendingInvitationsCount(){assertEquals(List.of("B","B"),HrPreparationRules.mentors(List.of(new HrPreparationRules.Load("A",2,2),new HrPreparationRules.Load("B",1,0)),2));}
    @Test void noMentorReturnsEmptyNotFakePerson(){assertEquals(List.of(),HrPreparationRules.mentors(List.of(),4));}
    @Test void twelveWeeksHasCorrectWeeksAndFriday(){var start=LocalDate.of(2027,2,1);var end=start.plusWeeks(12).minusDays(1);var result=HrPreparationRules.schedule(start,end);assertEquals(12,result.stream().filter(x->x.label().startsWith("Nhắc")).count());assertTrue(result.stream().allMatch(x->!x.date().isBefore(start)&&!x.date().isAfter(end)));assertEquals(start.plusWeeks(5),result.stream().filter(x->x.label().contains("giữa kỳ")).findFirst().orElseThrow().date());assertTrue(result.stream().filter(x->x.label().startsWith("Nhắc")).allMatch(x->x.date().getDayOfWeek()==DayOfWeek.FRIDAY));}
    @Test void shortPeriodDoesNotInventTwelveWeeks(){var result=HrPreparationRules.schedule(LocalDate.of(2027,1,1),LocalDate.of(2027,1,1));assertEquals(3,result.size());assertTrue(result.stream().allMatch(x->x.date().equals(LocalDate.of(2027,1,1))));assertTrue(result.stream().noneMatch(x->x.label().contains("giữa kỳ")));}
    @Test void missingOrReverseDatesProduceNoSchedule(){assertTrue(HrPreparationRules.schedule(null,LocalDate.now()).isEmpty());assertTrue(HrPreparationRules.schedule(LocalDate.now(),null).isEmpty());assertTrue(HrPreparationRules.schedule(LocalDate.of(2027,2,1),LocalDate.of(2027,1,1)).isEmpty());}
    @Test void crossingYearKeepsCivilDates(){var result=HrPreparationRules.schedule(LocalDate.of(2026,12,28),LocalDate.of(2027,1,17));assertEquals(LocalDate.of(2027,1,1),result.stream().filter(x->x.label().startsWith("Nhắc")).findFirst().orElseThrow().date());}
}
